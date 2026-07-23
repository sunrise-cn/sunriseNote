'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import { resolvePodcastAssetUrl } from '@/lib/api/podcasts'
import type { PodcastEpisode } from '@/lib/types/podcasts'

/**
 * 播客音频鉴权加载（抽取自 EpisodeCard.tsx 原 150-205 行逻辑）：
 * 后端受保护端点 → 带 Bearer 的 fetch → blob Object URL。
 *
 * 模块级缓存 + 引用计数：
 * - 同一集（按音频路径）只下载一次，PlayerBar / EpisodeCard 等
 *   多处同时消费时共享同一个 blob URL（评审 R8：防同集双下载）；
 * - 最后一个消费者卸载后延迟 revokeObjectURL（延迟是为了熬过
 *   React StrictMode 的挂载-卸载-重挂载序列，避免无谓重下）。
 */

interface AudioCacheEntry {
  url?: string
  error: boolean
  /** url 是否为本 hook 创建的 blob（需要 revoke） */
  owned: boolean
  refs: number
  promise: Promise<void> | null
  revokeTimer: ReturnType<typeof setTimeout> | null
}

const audioCache = new Map<string, AudioCacheEntry>()

const REVOKE_DELAY_MS = 1000

function readAuthToken(): string | undefined {
  if (typeof window === 'undefined') {
    return undefined
  }
  const raw = window.localStorage.getItem('auth-storage')
  if (!raw) {
    return undefined
  }
  try {
    const parsed = JSON.parse(raw)
    return parsed?.state?.token as string | undefined
  } catch (error) {
    console.error('Failed to parse auth storage', error)
    return undefined
  }
}

async function loadEpisodeAudio(
  episode: PodcastEpisode
): Promise<{ url?: string; owned: boolean }> {
  const directUrl = await resolvePodcastAssetUrl(episode.audio_url ?? episode.audio_file)

  // 无音频，或仅有公开 audio_file（外部 URL）：直接使用，不走鉴权 fetch
  if (!directUrl || !episode.audio_url) {
    return { url: directUrl, owned: false }
  }

  const token = readAuthToken()
  const headers: HeadersInit = {}
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const response = await fetch(directUrl, { headers })
  if (!response.ok) {
    throw new Error(`Audio request failed with status ${response.status}`)
  }
  const blob = await response.blob()
  return { url: URL.createObjectURL(blob), owned: true }
}

function cacheKeyFor(episode: PodcastEpisode): string {
  return episode.audio_url ?? episode.audio_file ?? episode.id
}

function dropEntry(key: string, entry: AudioCacheEntry) {
  if (entry.revokeTimer) {
    clearTimeout(entry.revokeTimer)
    entry.revokeTimer = null
  }
  if (entry.owned && entry.url) {
    URL.revokeObjectURL(entry.url)
  }
  audioCache.delete(key)
}

function acquire(episode: PodcastEpisode): { key: string; entry: AudioCacheEntry } {
  const key = cacheKeyFor(episode)
  let entry = audioCache.get(key)
  if (!entry) {
    const created: AudioCacheEntry = {
      url: undefined,
      error: false,
      owned: false,
      refs: 0,
      promise: null,
      revokeTimer: null,
    }
    created.promise = loadEpisodeAudio(episode)
      .then(({ url, owned }) => {
        created.url = url
        created.owned = owned
        // 下载完成时已无消费者（例如快速切集）：立即回收，防泄漏
        if (created.refs <= 0) {
          dropEntry(key, created)
        }
      })
      .catch((error) => {
        console.error('Unable to load podcast audio', error)
        created.error = true
      })
      .finally(() => {
        created.promise = null
      })
    audioCache.set(key, created)
    entry = created
  }
  if (entry.revokeTimer) {
    clearTimeout(entry.revokeTimer)
    entry.revokeTimer = null
  }
  entry.refs += 1
  return { key, entry }
}

function release(key: string) {
  const entry = audioCache.get(key)
  if (!entry) {
    return
  }
  entry.refs -= 1
  if (entry.refs > 0) {
    return
  }
  entry.revokeTimer = setTimeout(() => {
    const current = audioCache.get(key)
    if (current === entry && entry.refs <= 0) {
      dropEntry(key, entry)
    }
  }, REVOKE_DELAY_MS)
}

export interface PodcastAudioState {
  /** 可直接喂给 <audio> 的 URL（blob 或公开直链），未就绪为 undefined */
  audioUrl: string | undefined
  isLoading: boolean
  hasError: boolean
  /** 清缓存重新下载（用于失败重试） */
  reload: () => void
}

export function usePodcastAudio(episode: PodcastEpisode | null | undefined): PodcastAudioState {
  const [state, setState] = useState<Omit<PodcastAudioState, 'reload'>>({
    audioUrl: undefined,
    isLoading: false,
    hasError: false,
  })
  const [nonce, setNonce] = useState(0)

  const episodeId = episode?.id
  const key = episode ? cacheKeyFor(episode) : null
  // 缓存键相同（同集同音频路径）时不因父组件重渲染/对象重建而重新 acquire
  const episodeRef = useRef(episode)
  episodeRef.current = episode

  useEffect(() => {
    const currentEpisode = episodeRef.current
    if (!episodeId || !key || !currentEpisode) {
      setState({ audioUrl: undefined, isLoading: false, hasError: false })
      return
    }

    const { entry } = acquire(currentEpisode)
    let cancelled = false

    const sync = () => {
      if (cancelled) {
        return
      }
      setState({
        audioUrl: entry.url,
        isLoading: entry.promise !== null,
        hasError: entry.error,
      })
    }

    sync()
    if (entry.promise) {
      // promise 内部已 catch，不会 reject
      void entry.promise.then(sync)
    }

    return () => {
      cancelled = true
      release(key)
    }
  }, [episodeId, key, nonce])

  const reload = useCallback(() => {
    if (!key) {
      return
    }
    const entry = audioCache.get(key)
    if (entry) {
      dropEntry(key, entry)
    }
    setNonce((n) => n + 1)
  }, [key])

  return { ...state, reload }
}
