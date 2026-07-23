'use client'

import React, { useState, useEffect, useMemo, memo } from 'react'
import { SourceListResponse } from '@/lib/types/api'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator
} from '@/components/ui/dropdown-menu'
import {
  FileText,
  File,
  Globe,
  Play,
  Headphones,
  PenLine,
  ExternalLink,
  Upload,
  MoreVertical,
  Trash2,
  RefreshCw,
  Clock,
  CheckCircle,
  Check,
  AlertTriangle,
  Loader2,
  Unlink,
  type LucideIcon
} from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { useSourceStatus } from '@/lib/hooks/use-sources'
import { useTranslation } from '@/lib/hooks/use-translation'
import type { TFunction } from 'i18next'
import { cn } from '@/lib/utils'
import { ContextToggle } from '@/components/common/ContextToggle'
import { ContextSwitch, rememberSourceContextMode } from '@/components/sources/ContextSwitch'
import { getDateLocale } from '@/lib/utils/date-locale'
import type { ContextMode } from '@/lib/types/notebook-context'

interface SourceCardProps {
  source: SourceListResponse
  onDelete?: (sourceId: string) => void
  onRetry?: (sourceId: string) => void
  onRemoveFromNotebook?: (sourceId: string) => void
  onClick?: (sourceId: string) => void
  onRefresh?: () => void
  className?: string
  showRemoveFromNotebook?: boolean
  contextMode?: ContextMode
  onContextModeChange?: (mode: ContextMode) => void
  /**
   * 'row'  → compact workbench row (type icon block + title + status + meta +
   *          ContextSwitch), used by the notebook sources column.
   * 'card' → the legacy detailed card, kept visually unchanged for any other
   *          consumer (default).
   */
  displayVariant?: 'row' | 'card'
}

const SOURCE_TYPE_ICONS = {
  link: ExternalLink,
  upload: Upload,
  text: FileText,
} as const

const getStatusConfig = (t: TFunction) => ({
  new: {
    icon: Clock,
    color: 'text-primary',
    bgColor: 'bg-primary/10',
    borderColor: 'border-primary/20',
    label: t('sources.statusProcessing'),
    description: t('sources.statusPreparingDesc')
  },
  queued: {
    icon: Clock,
    color: 'text-primary',
    bgColor: 'bg-primary/10',
    borderColor: 'border-primary/20',
    label: t('sources.statusQueued'),
    description: t('sources.statusQueuedDesc')
  },
  running: {
    icon: Loader2,
    color: 'text-primary',
    bgColor: 'bg-primary/10',
    borderColor: 'border-primary/20',
    label: t('sources.statusProcessing'),
    description: t('sources.statusProcessingDesc')
  },
  completed: {
    icon: CheckCircle,
    color: 'text-success',
    bgColor: 'bg-success-soft',
    borderColor: 'border-success/20',
    label: t('sources.statusCompleted'),
    description: t('sources.statusCompletedDesc')
  },
  failed: {
    icon: AlertTriangle,
    color: 'text-destructive',
    bgColor: 'bg-destructive/10',
    borderColor: 'border-destructive/20',
    label: t('sources.statusFailed'),
    description: t('sources.statusFailedDesc')
  }
} as const)

type SourceStatus = 'new' | 'queued' | 'running' | 'completed' | 'failed'

function isSourceStatus(status: unknown): status is SourceStatus {
  return typeof status === 'string' && ['new', 'queued', 'running', 'completed', 'failed'].includes(status)
}

function getSourceType(source: SourceListResponse): 'link' | 'upload' | 'text' {
  // Determine type based on asset information
  if (source.asset?.url) return 'link'
  if (source.asset?.file_path) return 'upload'
  return 'text'
}

// ---------------------------------------------------------------------------
// Fine-grained type detection for the row variant's 40×40 icon block and the
// meta line prefix. Purely frontend inference from asset url / file extension
// (no backend metadata required).
// ---------------------------------------------------------------------------

type SourceKind = 'pdf' | 'link' | 'video' | 'audio' | 'text' | 'file'

const SOURCE_KIND_ICONS: Record<SourceKind, LucideIcon> = {
  pdf: FileText,
  link: Globe,
  video: Play,
  audio: Headphones,
  text: PenLine,
  file: File,
}

const VIDEO_URL_HOSTS = ['youtube.com', 'youtu.be', 'bilibili.com', 'b23.tv', 'vimeo.com']
const AUDIO_EXTENSIONS = ['mp3', 'wav', 'm4a', 'ogg', 'flac', 'aac', 'opus']
const VIDEO_EXTENSIONS = ['mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v']

function isVideoUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '')
    return VIDEO_URL_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))
  } catch {
    return /youtube|youtu\.be|bilibili|vimeo/i.test(url)
  }
}

function getSourceKind(source: SourceListResponse): { kind: SourceKind; extension?: string } {
  const url = source.asset?.url
  if (url) {
    return { kind: isVideoUrl(url) ? 'video' : 'link' }
  }
  const filePath = source.asset?.file_path
  if (filePath) {
    const extension = filePath.split('.').pop()?.toLowerCase() ?? ''
    if (extension === 'pdf') return { kind: 'pdf' }
    if (AUDIO_EXTENSIONS.includes(extension)) return { kind: 'audio' }
    if (VIDEO_EXTENSIONS.includes(extension)) return { kind: 'video' }
    return { kind: 'file', extension }
  }
  return { kind: 'text' }
}

function SourceCardImpl({
  source,
  onClick,
  onDelete,
  onRetry,
  onRemoveFromNotebook,
  onRefresh,
  className,
  showRemoveFromNotebook = false,
  contextMode,
  onContextModeChange,
  displayVariant = 'card'
}: SourceCardProps) {
  const { t, language } = useTranslation()
  const statusConfigMap = getStatusConfig(t)

  // Only fetch status for sources that might have async processing
  const sourceWithStatus = source as SourceListResponse & { command_id?: string; status?: string }

  // Track processing state to continue polling until we detect completion
  const [wasProcessing, setWasProcessing] = useState(false)

  // Only poll status while the source is actually being processed (or just finished
  // and we still need one more poll to catch completion). The list endpoint already
  // populates `status` alongside `command_id`, so we no longer poll for every
  // completed source — that scaled linearly with the number of cards and caused the
  // list lag reported in #503.
  //
  // A source with a `command_id` but no resolved `status` yet is still ambiguous
  // (it renders as a synthetic "new"), so keep polling those until a real status
  // arrives — otherwise such a card would be stuck "processing" forever.
  const shouldFetchStatus =
    sourceWithStatus.status === 'new' ||
    sourceWithStatus.status === 'queued' ||
    sourceWithStatus.status === 'running' ||
    (!!sourceWithStatus.command_id && !sourceWithStatus.status) ||
    wasProcessing // Keep polling if we were processing to catch the completion

  const { data: statusData, isLoading: statusLoading } = useSourceStatus(
    source.id,
    shouldFetchStatus
  )

  // Determine current status
  // If source has a command_id but no status, treat as "new" (just created)
  const rawStatus = statusData?.status || sourceWithStatus.status
  const currentStatus: SourceStatus = isSourceStatus(rawStatus)
    ? rawStatus
    : (sourceWithStatus.command_id ? 'new' : 'completed')


  // Track processing state and detect completion
  useEffect(() => {
    const currentStatusFromData = statusData?.status || sourceWithStatus.status

    // If we're currently processing, mark that we were processing
    if (currentStatusFromData === 'new' || currentStatusFromData === 'running' || currentStatusFromData === 'queued') {
      setWasProcessing(true)
    }

    // If we were processing and now completed/failed, trigger refresh and stop polling
    if (wasProcessing &&
        (currentStatusFromData === 'completed' || currentStatusFromData === 'failed')) {
      setWasProcessing(false) // Stop polling

      if (onRefresh) {
        setTimeout(() => onRefresh(), 500) // Small delay to ensure API is updated
      }
    }
  }, [statusData, sourceWithStatus.status, wasProcessing, onRefresh, source.id])

  const statusConfig = statusConfigMap[currentStatus] || statusConfigMap.completed
  const StatusIcon = statusConfig.icon
  const sourceType = getSourceType(source)
  const SourceTypeIcon = SOURCE_TYPE_ICONS[sourceType]

   const title = source.title || t('sources.untitledSource')

  const handleRetry = () => {
    if (onRetry) {
      onRetry(source.id)
    }
  }

  const handleDelete = () => {
    if (onDelete) {
      onDelete(source.id)
    }
  }

  const handleRemoveFromNotebook = () => {
    if (onRemoveFromNotebook) {
      onRemoveFromNotebook(source.id)
    }
  }

  const handleCardClick = () => {
    if (onClick) {
      onClick(source.id)
    }
  }

  const isProcessing: boolean = currentStatus === 'new' || currentStatus === 'running' || currentStatus === 'queued'
  const isFailed: boolean = currentStatus === 'failed'
  const isCompleted: boolean = currentStatus === 'completed'

  // Row-variant type block + meta line
  const { kind: sourceKind, extension: sourceExtension } = getSourceKind(source)
  const SourceKindIcon = SOURCE_KIND_ICONS[sourceKind]
  const sourceKindLabel = useMemo(() => {
    switch (sourceKind) {
      case 'pdf':
        return 'PDF'
      case 'link':
        return t('sources.typeWeb', '网页')
      case 'video':
        return t('sources.typeVideo', '视频')
      case 'audio':
        return t('sources.typeAudio', '音频')
      case 'text':
        return t('sources.typeNote', '笔记')
      case 'file':
      default:
        return sourceExtension
          ? sourceExtension.toUpperCase()
          : t('sources.typeFile', '文件')
    }
  }, [sourceKind, sourceExtension, t])

  const relativeImportTime = useMemo(() => {
    try {
      return formatDistanceToNow(new Date(source.created), {
        addSuffix: true,
        locale: getDateLocale(language),
      })
    } catch {
      return ''
    }
  }, [source.created, language])

  // MVP 过渡期保留 hover 显现的操作菜单（删除/移出笔记本/重试），后续收敛到详情页。
  const actionsMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 w-8 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
          onClick={(e) => e.stopPropagation()}
        >
          <MoreVertical className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-48">
      {showRemoveFromNotebook && (
        <>
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation()
              handleRemoveFromNotebook()
            }}
            disabled={!onRemoveFromNotebook}
          >
            <Unlink className="h-4 w-4 mr-2" />
            {t('sources.removeFromNotebook')}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
        </>
      )}

      {isFailed && (
        <>
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation()
              handleRetry()
            }}
            disabled={!onRetry}
          >
            <RefreshCw className="h-4 w-4 mr-2" />
            {t('sources.retryProcessing')}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
        </>
      )}

      <DropdownMenuItem
        onClick={(e) => {
          e.stopPropagation()
          handleDelete()
        }}
        disabled={!onDelete}
        className="text-destructive focus:text-destructive"
      >
        <Trash2 className="h-4 w-4 mr-2" />
        {t('sources.deleteSource')}
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
  )

  if (displayVariant === 'row') {
    // 「仅洞察 / 全文」细分标记：toggle 开启时追加在状态行末尾，可在
    // insights ⇄ full 间切换（无洞察的来源只有 full，标记不可点）。
    const showModeMarker = isCompleted && !!contextMode && contextMode !== 'off'
    const modeMarkerLabel =
      contextMode === 'insights'
        ? t('sources.modeInsightsOnly', '仅洞察')
        : t('sources.modeFullContent', '全文')

    return (
      <Card
        className={cn(
          'py-0 gap-0 transition-all duration-200 hover:shadow-md hover:border-primary/30 group relative cursor-pointer border border-border/60 dark:border-border/40',
          className
        )}
        onClick={handleCardClick}
      >
        <CardContent className="p-3">
          <div className="flex items-start gap-3">
            {/* Type icon block */}
            <div className="h-10 w-10 rounded-lg bg-muted flex items-center justify-center flex-shrink-0">
              <SourceKindIcon className="h-5 w-5 text-muted-foreground" />
            </div>

            {/* Title + status + meta */}
            <div className="flex-1 min-w-0">
              <h4
                className="text-sm font-semibold leading-snug line-clamp-2 break-all"
                title={title}
              >
                {title}
              </h4>

              {/* Status line */}
              {isCompleted && (
                <div className="flex items-center gap-1 mt-1.5 min-w-0">
                  <Check className="h-3 w-3 text-success flex-shrink-0" />
                  <span className="text-xs text-muted-foreground truncate">
                    {source.insights_count > 0
                      ? t('sources.embeddedWithInsights', '已嵌入 · {{count}} 条洞察', {
                          count: source.insights_count,
                        })
                      : t('sources.embedded', '已嵌入')}
                  </span>
                  {showModeMarker && (
                    source.insights_count > 0 && onContextModeChange ? (
                      <button
                        type="button"
                        className={cn(
                          'text-xs flex-shrink-0 hover:underline',
                          contextMode === 'insights' ? 'text-warning' : 'text-primary'
                        )}
                        title={t('sources.modeMarkerTooltip', '点击在「仅洞察」与「全文」间切换')}
                        onClick={(e) => {
                          e.stopPropagation()
                          const nextMode: ContextMode = contextMode === 'insights' ? 'full' : 'insights'
                          rememberSourceContextMode(source.id, nextMode)
                          onContextModeChange(nextMode)
                        }}
                      >
                        · {modeMarkerLabel}
                      </button>
                    ) : (
                      <span className="text-xs text-primary flex-shrink-0">
                        · {modeMarkerLabel}
                      </span>
                    )
                  )}
                </div>
              )}
              {currentStatus === 'queued' && (
                <p className="text-xs text-muted-foreground mt-1.5">
                  {t('sources.stageQueued', '排队中…')}
                </p>
              )}
              {(currentStatus === 'new' || currentStatus === 'running') && (
                <>
                  <p className="text-xs text-primary mt-1.5 truncate">
                    {statusData?.message || t('sources.stageProcessing', '处理中…')}
                  </p>
                  {/* Indeterminate progress: the backend exposes no real percent
                      (processing_info.progress is never produced, review E-2),
                      so a pulsing bar honestly signals "working". */}
                  <div className="h-1.5 rounded-full bg-muted overflow-hidden mt-1.5">
                    <div className="h-full w-full rounded-full bg-primary animate-pulse" />
                  </div>
                </>
              )}
              {isFailed && (
                <button
                  type="button"
                  className="flex items-center gap-1 text-xs text-destructive hover:underline mt-1.5"
                  title={statusData?.message || undefined}
                  disabled={!onRetry}
                  onClick={(e) => {
                    e.stopPropagation()
                    handleRetry()
                  }}
                >
                  <AlertTriangle className="h-3 w-3 flex-shrink-0" />
                  {t('sources.failedRetry', '处理失败 · 点击重试')}
                </button>
              )}

              {/* Meta line: 类型 · 相对时间（页数/时长元信息已裁决砍掉） */}
              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                {relativeImportTime
                  ? `${sourceKindLabel} · ${t('sources.importedAgo', '{{time}}导入', { time: relativeImportTime })}`
                  : sourceKindLabel}
              </p>
            </div>

            {/* Context switch + overflow actions */}
            <div className="flex items-center gap-1 flex-shrink-0 self-center">
              {onContextModeChange && contextMode && (
                <ContextSwitch
                  sourceId={source.id}
                  mode={contextMode}
                  insightsCount={source.insights_count}
                  disabled={isProcessing || isFailed}
                  disabledReason={t('sources.toggleDisabledProcessing', '处理完成后才能加入对话上下文')}
                  onChange={onContextModeChange}
                />
              )}
              {actionsMenu}
            </div>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card
      className={cn(
        'transition-all duration-200 hover:shadow-md group relative cursor-pointer border border-border/60 dark:border-border/40',
        className
      )}
      onClick={handleCardClick}
    >
      <CardContent className="px-3 py-1">
        {/* Header with status indicator */}
        <div className="flex items-start justify-between gap-3 mb-1">
          <div className="flex-1 min-w-0">
            {/* Status badge - only show if not completed */}
            {!isCompleted && (
              <div className="flex items-center gap-2 mb-2">
                <div className={cn(
                  'flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium',
                  statusConfig.bgColor,
                  statusConfig.color
                )}>
                  <StatusIcon className={cn(
                    'h-3 w-3',
                    isProcessing && 'animate-spin'
                  )} />
                  {statusLoading && shouldFetchStatus ? t('sources.checking') : statusConfig.label}
                </div>

                {/* Source type indicator */}
                <div className="flex items-center gap-1 text-muted-foreground">
                  <SourceTypeIcon className="h-3 w-3" />
                  <span className="text-xs capitalize">{t('common.source')}</span>
                </div>
              </div>
            )}

            {/* Title */}
            <div className={cn('mb-1.5', !isCompleted && 'mb-1')}>
              <h4
                className="text-sm font-medium leading-tight line-clamp-2 break-all"
                title={title}
              >
                {title}
              </h4>
            </div>

            {/* Processing message for active statuses */}
            {statusData?.message && (isProcessing || isFailed) && (
              <p className="text-xs text-muted-foreground mb-2 italic">
                {statusData.message}
              </p>
            )}

            {/* Metadata badges */}
            <div className="flex items-center gap-2 flex-wrap">
              {/* Source type badge */}
              <Badge variant="secondary" className="text-xs flex items-center gap-1">
                <SourceTypeIcon className="h-3 w-3" />
                {sourceType === 'link' ? t('sources.addUrl') : sourceType === 'upload' ? t('sources.uploadFile') : t('sources.enterText')}
              </Badge>

              {isCompleted && source.insights_count > 0 && (
                <Badge variant="outline" className="text-xs">
                  {t('sources.insightsCount').replace('{count}', source.insights_count.toString())}
                </Badge>
              )}
              {source.topics && source.topics.length > 0 && isCompleted && (
                <>
                  {source.topics.slice(0, 2).map((topic, index) => (
                    <Badge key={index} variant="outline" className="text-xs">
                      {topic}
                    </Badge>
                  ))}
                  {source.topics.length > 2 && (
                    <Badge variant="outline" className="text-xs">
                      +{source.topics.length - 2}
                    </Badge>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Context toggle and actions */}
          <div className="flex items-center gap-1">
            {/* Context toggle - only show if handler provided */}
            {onContextModeChange && contextMode && (
              <ContextToggle
                mode={contextMode}
                hasInsights={source.insights_count > 0}
                onChange={onContextModeChange}
              />
            )}

            {/* Actions dropdown */}
            {actionsMenu}
          </div>
        </div>
        {/* Prominent retry action surfaced directly on failed cards so it's
            discoverable without opening the dropdown menu (#726). */}
        {isFailed ? (
          <div className="flex gap-2 pt-2 border-t">
            <Button
              variant="default"
              size="sm"
              onClick={(e) => {
                e.stopPropagation()
                handleRetry()
              }}
              disabled={!onRetry}
              className="h-7 text-xs"
            >
              <RefreshCw className="h-3 w-3 mr-1" />
              {t('sources.retryProcessing')}
            </Button>
          </div>
        ) : null}

        {/* Processing progress indicator */}
        {isProcessing && typeof statusData?.processing_info?.progress === 'number' && (
          <div className="mt-3 pt-2 border-t">
            <div className="flex justify-between items-center mb-1">
            <span className="text-xs text-muted-foreground">{t('common.progress')}</span>
              <span className="text-xs text-muted-foreground">
                {Math.round(statusData.processing_info.progress as number)}%
              </span>
            </div>
            <div className="w-full bg-muted rounded-full h-1.5">
              <div
                className="bg-primary h-1.5 rounded-full transition-all duration-300"
                style={{ width: `${statusData.processing_info.progress as number}%` }}
              />
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/**
 * SourceCard is rendered in long lists (one per source). Without memoization, any
 * parent re-render (layout toggles, context-selection changes elsewhere) re-rendered
 * every card, causing UI jank that scaled with the number of sources (#503).
 *
 * We compare only the props that affect this card's rendered output. Handler identity
 * is intentionally ignored: callers often pass inline closures, and those closures
 * capture the source id, so a stale closure stays correct as long as the source data
 * below is unchanged.
 */
function topicsEqual(a?: string[], b?: string[]): boolean {
  if (a === b) return true
  if ((a?.length ?? 0) !== (b?.length ?? 0)) return false
  if (!a || !b) return true // both empty/undefined (lengths matched above)
  return a.every((topic, i) => topic === b[i])
}

function areEqual(prev: SourceCardProps, next: SourceCardProps): boolean {
  if (prev === next) return true

  const p = prev.source as SourceListResponse & { command_id?: string; status?: string }
  const n = next.source as SourceListResponse & { command_id?: string; status?: string }

  return (
    p.id === n.id &&
    p.title === n.title &&
    p.created === n.created &&
    p.updated === n.updated &&
    p.status === n.status &&
    p.command_id === n.command_id &&
    p.embedded === n.embedded &&
    p.insights_count === n.insights_count &&
    p.asset?.url === n.asset?.url &&
    p.asset?.file_path === n.asset?.file_path &&
    topicsEqual(p.topics, n.topics) &&
    prev.contextMode === next.contextMode &&
    prev.showRemoveFromNotebook === next.showRemoveFromNotebook &&
    prev.displayVariant === next.displayVariant &&
    prev.className === next.className
  )
}

export const SourceCard = memo(SourceCardImpl, areEqual)
