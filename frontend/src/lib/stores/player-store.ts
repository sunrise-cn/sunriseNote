import { create } from 'zustand'

import type { PodcastEpisode } from '@/lib/types/podcasts'

export type PlayerStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error'

/**
 * 全局底部播放器状态。
 *
 * 不 persist：音频 src 是会话级 blob URL，持久化只会留下失效地址。
 * 单一 <audio> 实例由 PlayerBar 持有并通过 `_bindAudio` 注册到模块变量，
 * store 只保存可序列化状态，动作直接驱动该元素。
 */

let audioEl: HTMLAudioElement | null = null

interface PlayerStore {
  currentEpisode: PodcastEpisode | null
  status: PlayerStatus
  currentTime: number
  duration: number
  playbackRate: number
  /** 已知集的时长缓存（episodeId → 秒），由 loadedmetadata 回填 */
  durations: Record<string, number>
  /** 同集 = 播放/暂停 toggle；异集 = 切换并自动播放 */
  play: (episode: PodcastEpisode) => void
  pause: () => void
  resume: () => void
  seekTo: (seconds: number) => void
  setRate: (rate: number) => void
  close: () => void
  /** 内部：PlayerBar 挂载时注册 <audio> 元素（卸载传 null） */
  _bindAudio: (el: HTMLAudioElement | null) => void
  /** 内部：PlayerBar 把元素事件同步回 store */
  _syncFromElement: (
    patch: Partial<Pick<PlayerStore, 'status' | 'currentTime' | 'duration'>>
  ) => void
}

export const usePlayerStore = create<PlayerStore>()((set, get) => ({
  currentEpisode: null,
  status: 'idle',
  currentTime: 0,
  duration: 0,
  playbackRate: 1,
  durations: {},

  play: (episode) => {
    const { currentEpisode, status } = get()
    if (currentEpisode?.id === episode.id) {
      // 同集 toggle
      if (status === 'playing') {
        get().pause()
        return
      }
      if (status === 'paused') {
        get().resume()
        return
      }
      if (status === 'loading') {
        return
      }
      // idle / error：重新加载播放
      set({ currentEpisode: episode, status: 'loading', currentTime: 0, duration: 0 })
      return
    }
    // 异集切换：停掉旧集，等待 PlayerBar 换上新 blob URL 后自动播放
    audioEl?.pause()
    set({ currentEpisode: episode, status: 'loading', currentTime: 0, duration: 0 })
  },

  pause: () => {
    // 'pause' 事件会把 status 同步为 'paused'
    audioEl?.pause()
  },

  resume: () => {
    if (!audioEl) {
      return
    }
    void audioEl.play().catch(() => set({ status: 'error' }))
  },

  seekTo: (seconds) => {
    if (!audioEl || !Number.isFinite(seconds)) {
      return
    }
    const elDuration = audioEl.duration
    const target = Number.isFinite(elDuration)
      ? Math.min(Math.max(seconds, 0), elDuration)
      : Math.max(seconds, 0)
    audioEl.currentTime = target
    set({ currentTime: target })
  },

  setRate: (rate) => {
    if (audioEl) {
      audioEl.playbackRate = rate
    }
    set({ playbackRate: rate })
  },

  close: () => {
    if (audioEl) {
      audioEl.pause()
      audioEl.removeAttribute('src')
      audioEl.load()
    }
    set({ currentEpisode: null, status: 'idle', currentTime: 0, duration: 0 })
  },

  _bindAudio: (el) => {
    audioEl = el
  },

  _syncFromElement: (patch) => {
    const episodeId = get().currentEpisode?.id
    if (episodeId && patch.duration && Number.isFinite(patch.duration)) {
      set((state) => ({
        ...patch,
        durations:
          state.durations[episodeId] === patch.duration
            ? state.durations
            : { ...state.durations, [episodeId]: patch.duration as number },
      }))
      return
    }
    set(patch)
  },
}))
