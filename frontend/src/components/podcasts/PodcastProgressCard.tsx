'use client'

import { Check, Circle, Headphones } from 'lucide-react'

import { Progress } from '@/components/ui/progress'
import {
  usePodcastProgress,
  type PodcastStageKey,
} from '@/lib/hooks/use-podcast-progress'
import { useTranslation } from '@/lib/hooks/use-translation'
import {
  FAILED_EPISODE_STATUSES,
  type EpisodeStatus,
  type PodcastEpisode,
} from '@/lib/types/podcasts'
import { cn } from '@/lib/utils'

/**
 * 播客「生成中」进度卡（四阶段：大纲/脚本/语音/混音）。
 * 用户裁决：进行中只呈现不确定态，不伪造百分比。
 * - full：56px SVG 环（进行中为不确定旋转弧）+ 标题 + 状态文案 + 四阶段条；
 * - inline：紧凑形态（不确定态滑动条 + 迷你阶段行）+「在右栏查看详情 →」。
 */

const STAGE_LABEL_DEFAULTS: Record<PodcastStageKey, string> = {
  outline: '大纲',
  transcript: '脚本',
  speech: '语音',
  mixing: '混音',
}

const STAGE_VERB_DEFAULTS: Record<PodcastStageKey, string> = {
  outline: '生成大纲中',
  transcript: '撰写脚本中',
  speech: '合成语音中',
  mixing: '混音处理中',
}

/** 不确定态滑动条（自带 keyframes，含 prefers-reduced-motion 降级） */
const INDETERMINATE_CSS = `
@keyframes sn-podcast-indeterminate {
  0% { left: -40%; }
  100% { left: 100%; }
}
.sn-podcast-indeterminate { animation: sn-podcast-indeterminate 1.4s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
  .sn-podcast-indeterminate { animation: none; }
}
`

function IndeterminateBar({ className }: { className?: string }) {
  return (
    <div
      className={cn('relative h-1.5 w-full overflow-hidden rounded-full bg-primary/15', className)}
    >
      <style>{INDETERMINATE_CSS}</style>
      <div className="sn-podcast-indeterminate absolute top-0 h-full w-2/5 rounded-full bg-primary" />
    </div>
  )
}

function ProgressRing({
  percent,
  indeterminate,
  failed,
}: {
  percent: number | null
  indeterminate: boolean
  failed: boolean
}) {
  const size = 56
  const strokeWidth = 5
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius

  return (
    <div className="relative h-14 w-14 flex-none">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-border"
        />
        {indeterminate ? (
          <g className="origin-center motion-safe:animate-spin">
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={`${circumference * 0.3} ${circumference * 0.7}`}
              className={failed ? 'stroke-destructive' : 'stroke-primary'}
            />
          </g>
        ) : (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - (percent ?? 0) / 100)}
            className={cn(
              'transition-[stroke-dashoffset] duration-500 ease-out',
              failed ? 'stroke-destructive' : 'stroke-primary'
            )}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        {failed ? (
          <span className="text-sm font-semibold text-destructive">!</span>
        ) : percent !== null ? (
          <span className="text-xs font-semibold text-primary">{percent}%</span>
        ) : (
          <Headphones className="h-4 w-4 text-primary" />
        )}
      </div>
    </div>
  )
}

export interface PodcastProgressCardProps {
  episode: PodcastEpisode
  variant?: 'full' | 'inline'
  onOpenStudio?: () => void
}

export function PodcastProgressCard({
  episode,
  variant = 'full',
  onOpenStudio,
}: PodcastProgressCardProps) {
  const { t } = useTranslation()
  const { stages, percent, isActive } = usePodcastProgress(episode)

  const status = (episode.job_status ?? 'unknown') as EpisodeStatus
  const isFailed = FAILED_EPISODE_STATUSES.includes(status)
  const isQueued = status === 'pending' || status === 'submitted'

  const activeStage = stages.find((stage) => stage.status === 'active')
  const statusVerb = isQueued
    ? t('studio.status.queued', '排队等待中')
    : isFailed
      ? t('studio.status.failed', '生成失败')
      : activeStage
        ? t(`studio.status.${activeStage.key}`, STAGE_VERB_DEFAULTS[activeStage.key])
        : t('podcasts.completedLabel')

  const speakers =
    episode.speaker_profile?.speakers
      ?.map((speaker) => speaker.name)
      .filter(Boolean)
      .join(' & ') ?? ''

  const statusLine = isFailed
    ? (episode.error_message?.split('\n')[0] ?? statusVerb)
    : [
        statusVerb,
        speakers
          ? t('studio.status.speakers', '主播：{{names}}', { names: speakers })
          : null,
      ]
        .filter(Boolean)
        .join(' · ')

  const stageCell = (stage: (typeof stages)[number], index: number, compact: boolean) => (
    <div
      key={stage.key}
      className={cn(
        'flex flex-1 flex-col items-center text-center',
        compact ? 'gap-0' : 'gap-0.5 px-1'
      )}
    >
      {!compact && (
        <span className="text-[10px] text-muted-foreground">
          {t('studio.stages.stageN', '阶段 {{n}}', { n: index + 1 })}
        </span>
      )}
      <span
        className={cn(
          'flex items-center gap-1 font-medium',
          compact ? 'text-[11px]' : 'text-xs',
          stage.status === 'done' && 'text-foreground',
          stage.status === 'active' && 'text-primary',
          stage.status === 'pending' && 'text-muted-foreground/60'
        )}
      >
        {t(`studio.stages.${stage.key}`, STAGE_LABEL_DEFAULTS[stage.key])}
        {stage.status === 'done' ? (
          <Check className="h-3 w-3" />
        ) : stage.status === 'active' ? (
          <span className="h-1.5 w-1.5 rounded-full bg-primary motion-safe:animate-pulse" />
        ) : (
          <Circle className="h-2.5 w-2.5" />
        )}
      </span>
    </div>
  )

  if (variant === 'inline') {
    return (
      <div
        className={cn(
          'rounded-xl border p-3',
          isFailed ? 'border-destructive/20 bg-destructive/5' : 'border-primary/20 bg-primary/5'
        )}
      >
        <div
          className={cn(
            'flex items-center gap-2 text-sm font-medium',
            isFailed ? 'text-destructive' : 'text-primary'
          )}
        >
          <Headphones className="h-4 w-4 flex-none" />
          <span className="min-w-0 truncate">
            {episode.name} · {statusVerb}
          </span>
        </div>
        <div className="mt-2">
          {isActive ? (
            <IndeterminateBar />
          ) : (
            <Progress value={percent ?? 0} className="h-1.5" />
          )}
        </div>
        <div className="mt-2 flex border-t border-primary/10 pt-2">
          {stages.map((stage, index) => stageCell(stage, index, true))}
        </div>
        {onOpenStudio ? (
          <button
            type="button"
            onClick={onOpenStudio}
            className="mt-2 text-xs font-medium text-primary hover:underline"
          >
            {t('studio.viewInStudio', '在右栏查看详情 →')}
          </button>
        ) : null}
      </div>
    )
  }

  return (
    <div
      className={cn(
        'rounded-xl border bg-card p-4 shadow-sm',
        isActive && 'ring-1 ring-primary/20',
        isFailed && 'ring-1 ring-destructive/20'
      )}
    >
      <div className="flex gap-3">
        <ProgressRing percent={percent} indeterminate={isActive && !isFailed} failed={isFailed} />
        <div className="min-w-0 flex-1">
          <h4 className="truncate text-sm font-semibold">{episode.name}</h4>
          <p
            className={cn(
              'mt-1 flex items-center gap-1.5 text-xs',
              isFailed ? 'text-destructive' : 'text-muted-foreground'
            )}
          >
            {isActive ? (
              <span className="h-1.5 w-1.5 flex-none rounded-full bg-primary motion-safe:animate-pulse" />
            ) : null}
            <span className="truncate">{statusLine}</span>
          </p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-4 divide-x border-t pt-3">
        {stages.map((stage, index) => stageCell(stage, index, false))}
      </div>
    </div>
  )
}
