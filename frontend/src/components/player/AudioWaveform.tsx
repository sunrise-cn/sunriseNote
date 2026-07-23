'use client'

import { useEffect, useMemo, useRef, useState } from 'react'

import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'

/**
 * 音频波形条：
 * - 提供 audioUrl 时用 Web Audio 解码真实 peaks（按 audioUrl 模块级缓存，
 *   同一音频只解码一次）；解码完成前/未提供 audioUrl 时渲染由 seed
 *   生成的确定性伪波形占位；解码失败降级为 Progress 进度条。
 * - 已播部分 bg-primary，未播 bg-muted-foreground/25。
 * - 点击/拖动 seek（onSeek 回调 0..1 进度）。
 */

const DEFAULT_BAR_COUNT = 64
/** 条高映射下限（设计规格 20%–100%） */
const MIN_BAR_HEIGHT = 0.2

/** 解码成功的 peaks 缓存（key = audioUrl，blob URL 随会话回收即可） */
const peaksCache = new Map<string, number[]>()

/** FNV-1a + xorshift 的确定性伪随机波形（占位用，同一 seed 恒定） */
function pseudoPeaks(seed: string, count: number): number[] {
  let h = 2166136261
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  const rand = () => {
    h ^= h << 13
    h ^= h >>> 17
    h ^= h << 5
    return (h >>> 0) / 4294967295
  }
  return Array.from({ length: count }, () => MIN_BAR_HEIGHT + rand() * (1 - MIN_BAR_HEIGHT))
}

async function decodePeaks(url: string, count: number): Promise<number[]> {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Waveform fetch failed with status ${response.status}`)
  }
  const buffer = await response.arrayBuffer()

  const AudioContextCtor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioContextCtor) {
    throw new Error('AudioContext unavailable')
  }
  const ctx = new AudioContextCtor()
  try {
    const audio = await ctx.decodeAudioData(buffer)
    const channel = audio.getChannelData(0)
    const blockSize = Math.max(1, Math.floor(channel.length / count))
    // 块内抽样步长，控制大文件的解码后处理耗时
    const stride = Math.max(1, Math.floor(blockSize / 32))
    const peaks: number[] = []
    let max = 0
    for (let i = 0; i < count; i += 1) {
      const start = i * blockSize
      let peak = 0
      for (let j = 0; j < blockSize && start + j < channel.length; j += stride) {
        const v = Math.abs(channel[start + j])
        if (v > peak) {
          peak = v
        }
      }
      peaks.push(peak)
      if (peak > max) {
        max = peak
      }
    }
    const normalizer = max > 0 ? max : 1
    return peaks.map((p) => MIN_BAR_HEIGHT + (p / normalizer) * (1 - MIN_BAR_HEIGHT))
  } finally {
    void ctx.close().catch(() => undefined)
  }
}

export interface AudioWaveformProps {
  /** 真实音频 URL（通常为 blob URL）；缺省时仅渲染伪波形 */
  audioUrl?: string
  /** 伪波形种子（一般用 episode.id） */
  seed?: string
  /** 已播进度 0..1 */
  progress?: number
  /** 点击/拖动 seek 回调，传入 0..1；缺省时不可交互 */
  onSeek?: (fraction: number) => void
  barCount?: number
  className?: string
}

export function AudioWaveform({
  audioUrl,
  seed = '',
  progress = 0,
  onSeek,
  barCount = DEFAULT_BAR_COUNT,
  className,
}: AudioWaveformProps) {
  const [realPeaks, setRealPeaks] = useState<number[] | null>(null)
  const [decodeFailed, setDecodeFailed] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const draggingRef = useRef(false)

  const fallbackPeaks = useMemo(() => pseudoPeaks(seed, barCount), [seed, barCount])

  useEffect(() => {
    if (!audioUrl) {
      setRealPeaks(null)
      setDecodeFailed(false)
      return
    }
    const cached = peaksCache.get(audioUrl)
    if (cached) {
      setRealPeaks(cached)
      setDecodeFailed(false)
      return
    }
    let cancelled = false
    setDecodeFailed(false)
    decodePeaks(audioUrl, barCount)
      .then((peaks) => {
        if (cancelled) {
          return
        }
        // 简单容量上限，防长期会话无限增长
        if (peaksCache.size >= 20) {
          const oldest = peaksCache.keys().next().value
          if (oldest !== undefined) {
            peaksCache.delete(oldest)
          }
        }
        peaksCache.set(audioUrl, peaks)
        setRealPeaks(peaks)
      })
      .catch((error) => {
        if (cancelled) {
          return
        }
        console.error('Unable to decode audio waveform', error)
        setDecodeFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [audioUrl, barCount])

  if (decodeFailed) {
    return (
      <div className={cn('flex items-center', className)}>
        <Progress value={Math.min(Math.max(progress, 0), 1) * 100} className="h-1.5 w-full" />
      </div>
    )
  }

  const peaks = realPeaks ?? fallbackPeaks
  const clamped = Math.min(Math.max(progress, 0), 1)
  const interactive = typeof onSeek === 'function'

  const seekFromClientX = (clientX: number) => {
    const el = containerRef.current
    if (!el || !onSeek) {
      return
    }
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0) {
      return
    }
    onSeek(Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1))
  }

  return (
    <div
      ref={containerRef}
      role={interactive ? 'slider' : undefined}
      aria-valuemin={interactive ? 0 : undefined}
      aria-valuemax={interactive ? 100 : undefined}
      aria-valuenow={interactive ? Math.round(clamped * 100) : undefined}
      tabIndex={interactive ? 0 : undefined}
      className={cn(
        'flex w-full items-end gap-[2px]',
        interactive && 'cursor-pointer touch-none',
        className
      )}
      onPointerDown={
        interactive
          ? (event) => {
              draggingRef.current = true
              event.currentTarget.setPointerCapture(event.pointerId)
              seekFromClientX(event.clientX)
            }
          : undefined
      }
      onPointerMove={
        interactive
          ? (event) => {
              if (draggingRef.current) {
                seekFromClientX(event.clientX)
              }
            }
          : undefined
      }
      onPointerUp={
        interactive
          ? (event) => {
              draggingRef.current = false
              if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                event.currentTarget.releasePointerCapture(event.pointerId)
              }
            }
          : undefined
      }
      onPointerCancel={
        interactive
          ? () => {
              draggingRef.current = false
            }
          : undefined
      }
      onKeyDown={
        interactive
          ? (event) => {
              if (event.key === 'ArrowLeft') {
                event.preventDefault()
                onSeek?.(Math.max(clamped - 0.05, 0))
              } else if (event.key === 'ArrowRight') {
                event.preventDefault()
                onSeek?.(Math.min(clamped + 0.05, 1))
              }
            }
          : undefined
      }
    >
      {peaks.map((peak, index) => (
        <div
          key={index}
          className={cn(
            'min-w-[2px] flex-1 rounded-full transition-colors',
            index / barCount < clamped ? 'bg-primary' : 'bg-muted-foreground/25'
          )}
          style={{ height: `${Math.round(peak * 100)}%` }}
        />
      ))}
    </div>
  )
}
