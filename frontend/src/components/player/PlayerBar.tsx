'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2, Pause, Play, RotateCcw, X } from 'lucide-react'

import { AudioWaveform } from '@/components/player/AudioWaveform'
import { Button } from '@/components/ui/button'
import { usePodcastAudio } from '@/lib/hooks/use-podcast-audio'
import { useTranslation } from '@/lib/hooks/use-translation'
import { usePlayerStore } from '@/lib/stores/player-store'
import { cn } from '@/lib/utils'

/**
 * 底部全局播放器条：
 * - 仅 currentEpisode 非空时渲染，slide-up 进入，关闭下滑隐藏；
 * - 持有唯一 <audio> 实例并注册到 player-store（跨路由播放不中断
 *   依赖它被挂在 dashboard layout 全局层）；
 * - 左：播放/暂停圆钮 + 集名/副标题；中：波形（点击/拖动 seek）；
 *   右：时间码、倍速（0.75–2x 循环）、关闭；
 * - 快捷键：Space 播放/暂停，←/→ ±5s（输入态豁免）。
 */

/** 倍速循环：1.0 → 1.25 → 1.5 → 2.0 → 0.75 → 1.0 */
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

export function PlayerBar() {
  const { t } = useTranslation()
  const currentEpisode = usePlayerStore((s) => s.currentEpisode)
  const status = usePlayerStore((s) => s.status)
  const currentTime = usePlayerStore((s) => s.currentTime)
  const duration = usePlayerStore((s) => s.duration)
  const playbackRate = usePlayerStore((s) => s.playbackRate)
  const syncFromElement = usePlayerStore((s) => s._syncFromElement)

  const { audioUrl, isLoading, hasError, reload } = usePodcastAudio(currentEpisode)
  const audioRef = useRef<HTMLAudioElement>(null)
  const [closing, setClosing] = useState(false)

  const visible = currentEpisode !== null

  // 注册唯一 <audio> 实例到 store（暂停/seek/倍速由 store 动作直接驱动它）
  useEffect(() => {
    if (!visible) {
      return
    }
    const el = audioRef.current
    usePlayerStore.getState()._bindAudio(el)
    return () => usePlayerStore.getState()._bindAudio(null)
  }, [visible])

  // blob URL 就绪后装源；新集（status=loading）自动播放
  useEffect(() => {
    const el = audioRef.current
    if (!el || !audioUrl) {
      return
    }
    const store = usePlayerStore.getState()
    if (el.getAttribute('src') !== audioUrl) {
      el.src = audioUrl
      el.playbackRate = store.playbackRate
    }
    if (store.status === 'loading') {
      void el.play().catch(() => store._syncFromElement({ status: 'error' }))
    }
  }, [audioUrl, status])

  // 鉴权 fetch 失败 → store 置错误态（标题区显示重试）
  useEffect(() => {
    if (hasError && visible) {
      usePlayerStore.getState()._syncFromElement({ status: 'error' })
    }
  }, [hasError, visible])

  // 快捷键：Space 播放/暂停，←/→ ±5s；输入态与按钮聚焦态豁免
  useEffect(() => {
    if (!visible) {
      return
    }
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) {
        return
      }
      const store = usePlayerStore.getState()
      if (event.key === ' ') {
        // 焦点在按钮/链接上时 Space 走原生激活语义
        if (target?.closest('button, a[href], [role="button"]')) {
          return
        }
        event.preventDefault()
        if (store.status === 'playing') {
          store.pause()
        } else if (store.status === 'paused') {
          store.resume()
        }
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        // 波形 slider 自行处理方向键
        if (target?.closest('[role="slider"]')) {
          return
        }
        event.preventDefault()
        store.seekTo(store.currentTime + (event.key === 'ArrowLeft' ? -5 : 5))
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [visible])

  if (!currentEpisode) {
    return null
  }

  const handleToggle = () => {
    if (status === 'playing') {
      usePlayerStore.getState().pause()
    } else if (status === 'paused') {
      usePlayerStore.getState().resume()
    } else if (status === 'error') {
      reload()
    }
  }

  const handleClose = () => {
    setClosing(true)
    window.setTimeout(() => {
      usePlayerStore.getState().close()
      setClosing(false)
    }, 200)
  }

  const handleRateCycle = () => {
    const index = RATE_STEPS.indexOf(playbackRate)
    const next = RATE_STEPS[(index + 1) % RATE_STEPS.length]
    usePlayerStore.getState().setRate(next)
  }

  const speakers =
    currentEpisode.speaker_profile?.speakers?.map((s) => s.name).filter(Boolean).join(' & ') ?? ''
  const subtitle = [currentEpisode.episode_profile?.name, speakers].filter(Boolean).join(' · ')

  const busy = status === 'loading' || isLoading
  const failed = status === 'error' || hasError
  const progress = duration > 0 ? currentTime / duration : 0

  return (
    <div
      role="region"
      aria-label={t('player.ariaLabel', '播客播放器')}
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 h-16 border-t bg-card/95 backdrop-blur',
        'transition-transform duration-200',
        closing ? 'translate-y-full' : 'translate-y-0',
        !closing &&
          'motion-safe:animate-in motion-safe:slide-in-from-bottom-full motion-safe:duration-300'
      )}
    >
      <audio
        ref={audioRef}
        preload="auto"
        onTimeUpdate={(event) => syncFromElement({ currentTime: event.currentTarget.currentTime })}
        onLoadedMetadata={(event) => {
          const d = event.currentTarget.duration
          syncFromElement({ duration: Number.isFinite(d) ? d : 0 })
        }}
        onDurationChange={(event) => {
          const d = event.currentTarget.duration
          syncFromElement({ duration: Number.isFinite(d) ? d : 0 })
        }}
        onPlay={() => syncFromElement({ status: 'playing' })}
        onPause={() => {
          if (usePlayerStore.getState().status === 'playing') {
            syncFromElement({ status: 'paused' })
          }
        }}
        onEnded={() => syncFromElement({ status: 'paused' })}
        onError={() => syncFromElement({ status: 'error' })}
      />

      <div className="flex h-full items-center gap-3 px-3 sm:gap-4 sm:px-4">
        {/* 左：播放钮 + 集名/副标题 */}
        <div className="flex min-w-0 flex-1 items-center gap-3 md:w-1/4 md:flex-none">
          <button
            type="button"
            onClick={handleToggle}
            disabled={busy}
            aria-label={
              failed
                ? t('player.retry', '重试')
                : status === 'playing'
                  ? t('player.pause', '暂停')
                  : t('player.play', '播放')
            }
            className={cn(
              'flex h-10 w-10 flex-none items-center justify-center rounded-full',
              'bg-primary text-primary-foreground transition-colors hover:bg-primary/90',
              'disabled:opacity-60'
            )}
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : failed ? (
              <RotateCcw className="h-4 w-4" />
            ) : status === 'playing' ? (
              <Pause className="h-4 w-4" />
            ) : (
              <Play className="h-4 w-4 translate-x-[1px]" />
            )}
          </button>
          <div className="min-w-0">
            <p
              className={cn(
                'truncate text-sm font-medium',
                failed && 'text-destructive'
              )}
            >
              {failed ? t('player.loadError', '音频加载失败') : currentEpisode.name}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {failed ? currentEpisode.name : subtitle}
            </p>
          </div>
        </div>

        {/* 中：波形（移动端降级隐藏，保持单行精简） */}
        <div className="hidden md:flex md:flex-1 md:justify-center">
          <AudioWaveform
            audioUrl={audioUrl}
            seed={currentEpisode.id}
            progress={progress}
            onSeek={duration > 0 ? (fraction) => usePlayerStore.getState().seekTo(fraction * duration) : undefined}
            className="h-10 max-w-[720px]"
          />
        </div>

        {/* 右：时间码 + 倍速 + 关闭 */}
        <div className="flex flex-none items-center gap-2 sm:gap-3 md:w-1/4 md:justify-end">
          <span className="text-xs tabular-nums text-muted-foreground md:hidden">
            {formatTime(currentTime)}
          </span>
          <span className="hidden text-xs tabular-nums text-muted-foreground md:inline">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
          <button
            type="button"
            onClick={handleRateCycle}
            aria-label={t('player.speed', '倍速')}
            className="hidden rounded-md border px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:text-foreground md:inline-flex"
          >
            {formatRate(playbackRate)}
          </button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleClose}
            aria-label={t('player.close', '关闭')}
            className="h-8 w-8 text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}
