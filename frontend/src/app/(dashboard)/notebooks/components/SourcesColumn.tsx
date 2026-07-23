'use client'

import { useState, useMemo, useRef, useCallback, useEffect } from 'react'
import { SourceListResponse } from '@/lib/types/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Plus, FileText, Link2, MoreHorizontal } from 'lucide-react'
import { AddSourceDialog } from '@/components/sources/AddSourceDialog'
import { AddExistingSourceDialog } from '@/components/sources/AddExistingSourceDialog'
import { SourceCard } from '@/components/sources/SourceCard'
import { ContextMeter } from '@/components/notebooks/ContextMeter'
import { useDeleteSource, useRetrySource, useRemoveSourceFromNotebook } from '@/lib/hooks/use-sources'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { useModalManager } from '@/lib/hooks/use-modal-manager'
import { ContextMode } from '../[id]/page'
import type { SourceBulkAction } from '@/lib/utils/source-context'
import { CollapsibleColumn, createCollapseButton } from '@/components/notebooks/CollapsibleColumn'
import { useNotebookColumnsStore } from '@/lib/stores/notebook-columns-store'
import { useTranslation } from '@/lib/hooks/use-translation'

interface SourcesColumnProps {
  sources?: SourceListResponse[]
  isLoading: boolean
  notebookId: string
  notebookName?: string
  onRefresh?: () => void
  contextSelections?: Record<string, ContextMode>
  onContextModeChange?: (sourceId: string, mode: ContextMode) => void
  onBulkContextModeChange?: (action: SourceBulkAction) => void
  // Pagination props
  hasNextPage?: boolean
  isFetchingNextPage?: boolean
  fetchNextPage?: () => void
}

/** Skeleton placeholder card: 40×40 icon block + two bars + switch pill. */
function SourceCardSkeleton() {
  return (
    <div className="rounded-xl border border-border/60 bg-card p-3 animate-pulse">
      <div className="flex items-start gap-3">
        <div className="h-10 w-10 rounded-lg bg-muted flex-shrink-0" />
        <div className="flex-1 space-y-2 py-0.5">
          <div className="h-3.5 w-[70%] rounded bg-muted" />
          <div className="h-3 w-[45%] rounded bg-muted" />
        </div>
        <div className="h-5 w-9 rounded-full bg-muted flex-shrink-0 self-center" />
      </div>
    </div>
  )
}

export function SourcesColumn({
  sources,
  isLoading,
  notebookId,
  onRefresh,
  contextSelections,
  onContextModeChange,
  onBulkContextModeChange,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
}: SourcesColumnProps) {
  const { t } = useTranslation()
  const [addDialogOpen, setAddDialogOpen] = useState(false)
  const [addExistingDialogOpen, setAddExistingDialogOpen] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [sourceToDelete, setSourceToDelete] = useState<string | null>(null)
  const [removeDialogOpen, setRemoveDialogOpen] = useState(false)
  const [sourceToRemove, setSourceToRemove] = useState<string | null>(null)

  const { openModal } = useModalManager()
  const deleteSource = useDeleteSource()
  const retrySource = useRetrySource()
  const removeFromNotebook = useRemoveSourceFromNotebook()

  // Collapsible column state
  const { sourcesCollapsed, toggleSources } = useNotebookColumnsStore()
  const collapseButton = useMemo(
    () => createCollapseButton(toggleSources, t('navigation.sources')),
    [toggleSources, t('navigation.sources')]
  )

  // Scroll container ref for infinite scroll
  const scrollContainerRef = useRef<HTMLDivElement>(null)

  // Handle scroll for infinite loading
  const handleScroll = useCallback(() => {
    const container = scrollContainerRef.current
    if (!container || !hasNextPage || isFetchingNextPage || !fetchNextPage) return

    const { scrollTop, scrollHeight, clientHeight } = container
    // Load more when user scrolls within 200px of the bottom
    if (scrollHeight - scrollTop - clientHeight < 200) {
      fetchNextPage()
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])

  // Attach scroll listener
  useEffect(() => {
    const container = scrollContainerRef.current
    if (!container) return

    container.addEventListener('scroll', handleScroll)
    return () => container.removeEventListener('scroll', handleScroll)
  }, [handleScroll])

  const handleDeleteClick = (sourceId: string) => {
    setSourceToDelete(sourceId)
    setDeleteDialogOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (!sourceToDelete) return

    try {
      await deleteSource.mutateAsync(sourceToDelete)
      setDeleteDialogOpen(false)
      setSourceToDelete(null)
      onRefresh?.()
    } catch (error) {
      console.error('Failed to delete source:', error)
    }
  }

  const handleRemoveFromNotebook = (sourceId: string) => {
    setSourceToRemove(sourceId)
    setRemoveDialogOpen(true)
  }

  const handleRemoveConfirm = async () => {
    if (!sourceToRemove) return

    try {
      await removeFromNotebook.mutateAsync({
        notebookId,
        sourceId: sourceToRemove
      })
      setRemoveDialogOpen(false)
      setSourceToRemove(null)
    } catch (error) {
      console.error('Failed to remove source from notebook:', error)
      // Error toast is handled by the hook
    }
  }

  const handleRetry = async (sourceId: string) => {
    try {
      await retrySource.mutateAsync(sourceId)
    } catch (error) {
      console.error('Failed to retry source:', error)
    }
  }

  const handleSourceClick = (sourceId: string) => {
    openModal('source', sourceId)
  }

  const hasSources = !!sources && sources.length > 0

  // 虚线「添加来源」大按钮：列表尾部（随滚动）与空态内共用。
  const dashedAddButton = (
    <button
      type="button"
      onClick={() => setAddDialogOpen(true)}
      className="w-full h-12 rounded-xl border-2 border-dashed border-muted-foreground/30 bg-transparent flex items-center justify-center gap-2 text-sm font-medium text-muted-foreground hover:border-primary/50 hover:text-primary hover:bg-primary/5 transition-colors"
    >
      <Plus className="h-4 w-4" />
      {t('sources.addSource')}
    </button>
  )

  return (
    <>
      <CollapsibleColumn
        isCollapsed={sourcesCollapsed}
        onToggle={toggleSources}
        collapsedIcon={FileText}
        collapsedLabel={t('navigation.sources')}
      >
        <Card className="h-full flex flex-col flex-1 overflow-hidden gap-4 py-4">
          <CardHeader className="px-4 pb-0 flex-shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <CardTitle className="text-base font-semibold truncate">
                  {t('sources.columnTitle', '资料 Sources')}
                </CardTitle>
                {hasSources && (
                  <span className="bg-muted text-muted-foreground text-xs font-medium rounded-full px-2 py-0.5 flex-shrink-0 tabular-nums">
                    {sources.length}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                {/* 溢出菜单：批量上下文操作 + 添加已有来源（评审 E-6 保留入口） */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      title={t('sources.moreActions', '更多操作')}
                      aria-label={t('sources.moreActions', '更多操作')}
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => setAddExistingDialogOpen(true)}>
                      <Link2 className="h-4 w-4 mr-2" />
                      {t('sources.addExistingTitle')}
                    </DropdownMenuItem>
                    {onBulkContextModeChange && hasSources && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => onBulkContextModeChange('insights')}>
                          {t('sources.includeAllInsights')}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => onBulkContextModeChange('full')}>
                          {t('sources.includeAllFull')}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => onBulkContextModeChange('exclude')}>
                          {t('sources.excludeAllFromContext')}
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
                {/* 圆形「+」：直接打开添加来源 Modal */}
                <button
                  type="button"
                  onClick={() => setAddDialogOpen(true)}
                  title={t('sources.addSource')}
                  aria-label={t('sources.addSource')}
                  className="h-7 w-7 rounded-full bg-muted hover:bg-primary/10 flex items-center justify-center transition-colors group/add"
                >
                  <Plus className="h-4 w-4 text-muted-foreground group-hover/add:text-primary" />
                </button>
                {collapseButton}
              </div>
            </div>
          </CardHeader>

          <CardContent ref={scrollContainerRef} className="flex-1 overflow-y-auto min-h-0 px-4">
            {isLoading ? (
              <div className="space-y-3">
                <SourceCardSkeleton />
                <SourceCardSkeleton />
                <SourceCardSkeleton />
              </div>
            ) : !hasSources ? (
              <div className="h-full flex flex-col items-center justify-center gap-3 py-8 text-center">
                <div className="h-14 w-14 rounded-xl bg-muted flex items-center justify-center">
                  <FileText className="h-7 w-7 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-sm font-medium">{t('sources.emptyTitle', '还没有资料')}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {t('sources.emptyDescription', '添加 PDF、网页、音视频，开始与资料对话')}
                  </p>
                </div>
                {dashedAddButton}
              </div>
            ) : (
              <div className="space-y-3">
                {sources.map((source) => (
                  <SourceCard
                    key={source.id}
                    source={source}
                    displayVariant="row"
                    onClick={handleSourceClick}
                    onDelete={handleDeleteClick}
                    onRetry={handleRetry}
                    onRemoveFromNotebook={handleRemoveFromNotebook}
                    onRefresh={onRefresh}
                    showRemoveFromNotebook={true}
                    contextMode={contextSelections?.[source.id]}
                    onContextModeChange={onContextModeChange
                      ? (mode) => onContextModeChange(source.id, mode)
                      : undefined
                    }
                  />
                ))}
                {/* Skeleton appended while fetching the next page */}
                {isFetchingNextPage && <SourceCardSkeleton />}
                {dashedAddButton}
              </div>
            )}
          </CardContent>

          {/* 上下文用量卡：固定底部，空态/加载时隐藏 */}
          {hasSources && !isLoading && contextSelections && (
            <ContextMeter
              notebookId={notebookId}
              contextSelections={contextSelections}
              className="mx-4"
            />
          )}
        </Card>
      </CollapsibleColumn>

      <AddSourceDialog
        open={addDialogOpen}
        onOpenChange={setAddDialogOpen}
        defaultNotebookId={notebookId}
      />

      <AddExistingSourceDialog
        open={addExistingDialogOpen}
        onOpenChange={setAddExistingDialogOpen}
        notebookId={notebookId}
        onSuccess={onRefresh}
      />

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title={t('sources.delete')}
        description={t('sources.deleteConfirm')}
        confirmText={t('common.delete')}
        onConfirm={handleDeleteConfirm}
        isLoading={deleteSource.isPending}
        confirmVariant="destructive"
      />

      <ConfirmDialog
        open={removeDialogOpen}
        onOpenChange={setRemoveDialogOpen}
        title={t('sources.removeFromNotebook')}
        description={t('sources.removeConfirm')}
        confirmText={t('common.remove')}
        onConfirm={handleRemoveConfirm}
        isLoading={removeFromNotebook.isPending}
        confirmVariant="default"
      />
    </>
  )
}
