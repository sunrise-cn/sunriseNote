'use client'

import { formatDistanceToNow } from 'date-fns'
import { Loader2, Pause, Play } from 'lucide-react'

import { AudioWaveform } from '@/components/player/AudioWaveform'
import { useTranslation } from '@/lib/hooks/use-translation'
import { usePlayerStore } from '@/lib/stores/player-store'
import type { PodcastEpisode } from '@/lib/types/podcasts'
import { getDateLocale } from '@/lib/utils/date-locale'
import { cn } from '@/lib/utils'

/**
 * Studio 产出流里的已完成播客紧凑卡：
 * 播放钮 + 标题 + 时长/主播副标题 + 波形条，点击播放钮写入
 * player-store 唤起底部全局播放器（同集再点 = 播放/暂停 toggle）。
 * 时长一期不落库：优先读播放器元数据缓存（durations），未播过的集不显示。
 */

const RATE_STEPS = [1, 1.25, 1.5, 2, 0.75]

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return '0:00'
  }
  const total = Math.floor(seconds)
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  return `${minutes}:${rest.toString().padStart(2, '0')}`
}

function formatRate(rate: number): string {
  return `${Number.isInteger(rate) ? rate.toFixed(1) : rate}x`
}

export interface StudioEpisodeCardProps {
  episode: PodcastEpisode
}

export function StudioEpisodeCard({ episode }: StudioEpisodeCardProps) {
  const { t, language } = useTranslation()

  const currentEpisodeId = usePlayerStore((s) => s.currentEpisode?.id)
  const status = usePlayerStore((s) => s.status)
  const currentTime = usePlayerStore((s) => s.currentTime)
  const duration = usePlayerStore((s) => s.duration)
  const playbackRate = usePlayerStore((s) => s.playbackRate)
  const cachedDuration = usePlayerStore((s) => s.durations[episode.id])
  const play = usePlayerStore((s) => s.play)
  const setRate = usePlayerStore((s) => s.setRate)

  const isCurrent = currentEpisodeId === episode.id
  const isPlaying = isCurrent && status === 'playing'
  const isLoading = isCurrent && status === 'loading'

  const speakers =
    episode.speaker_profile?.speakers
      ?.map((speaker) => speaker.name)
      .filter(Boolean)
      .join(' & ') ?? ''

  const knownDuration = isCurrent && duration > 0 ? duration : cachedDuration
  const createdLabel = episode.created
    ? formatDistanceToNow(new Date(episode.created), {
        addSuffix: true,
        locale: getDateLocale(language),
      })
    : null

  const subtitle = [
    knownDuration ? formatTime(knownDuration) : null,
    speakers || null,
    createdLabel,
  ]
    .filter(Boolean)
    .join(' · ')

  const progress = isCurrent && duration > 0 ? currentTime / duration : 0

  const handleRateCycle = () => {
    const index = RATE_STEPS.indexOf(playbackRate)
    setRate(RATE_STEPS[(index + 1) % RATE_STEPS.length])
  }

  return (
    <div
      className={cn(
        'rounded-xl border bg-card p-3 shadow-sm',
        isCurrent && 'ring-1 ring-primary/20'
      )}
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => play(episode)}
          aria-label={isPlaying ? t('player.pause', '暂停') : t('player.play', '播放')}
          className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-primary text-primary-foreground transition-colors hover:bg-primary/90"
        >
          {isLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : isPlaying ? (
            <Pause className="h-4 w-4" />
          ) : (
            <Play className="h-4 w-4 translate-x-[1px]" />
          )}
        </button>
        <div className="min-w-0 flex-1">
          <h4 className="truncate text-sm font-semibold">{episode.name}</h4>
          {subtitle ? (
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        {isCurrent ? (
          <button
            type="button"
            onClick={handleRateCycle}
            aria-label={t('player.speed', '倍速')}
            className="flex-none rounded-md border px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            {formatRate(playbackRate)}
          </button>
        ) : null}
      </div>
      <AudioWaveform
        seed={episode.id}
        progress={progress}
        barCount={48}
        className="mt-2 h-6"
      />
    </div>
  )
}
