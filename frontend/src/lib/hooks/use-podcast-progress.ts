'use client'

import { useMemo } from 'react'

import {
  ACTIVE_EPISODE_STATUSES,
  type EpisodeStatus,
  type PodcastEpisode,
} from '@/lib/types/podcasts'

/**
 * 播客四阶段进度 —— 纯前端语义映射（用户裁决：后端零改动）。
 *
 * 不伪造百分比：
 * - completed → 四阶段一次全部点亮，percent = 100；
 * - running/processing → 语音阶段 active，percent = null（UI 渲染不确定态）；
 * - pending/submitted → 大纲阶段 active（排队中），percent = null；
 * - failed/error → 全部 pending，由卡片自行渲染失败态。
 *
 * 后端日后写入真实 {stage, percent} 时，只需替换此映射，
 * stages 数据结构对消费方零改动。
 */

export type PodcastStageKey = 'outline' | 'transcript' | 'speech' | 'mixing'
export type PodcastStageStatus = 'done' | 'active' | 'pending'

export interface PodcastProgressStage {
  key: PodcastStageKey
  status: PodcastStageStatus
  percent?: number
}

export interface PodcastProgress {
  stages: PodcastProgressStage[]
  /** 总进度百分比；进行中恒为 null（不确定态，不伪造） */
  percent: number | null
  isActive: boolean
}

const STAGE_KEYS: PodcastStageKey[] = ['outline', 'transcript', 'speech', 'mixing']

function stagesFromStatus(status: EpisodeStatus): PodcastProgressStage[] {
  if (status === 'completed') {
    return STAGE_KEYS.map((key) => ({ key, status: 'done' }))
  }
  if (status === 'running' || status === 'processing') {
    return STAGE_KEYS.map((key) => {
      if (key === 'outline' || key === 'transcript') {
        return { key, status: 'done' }
      }
      if (key === 'speech') {
        return { key, status: 'active' }
      }
      return { key, status: 'pending' }
    })
  }
  if (status === 'pending' || status === 'submitted') {
    return STAGE_KEYS.map((key) => ({
      key,
      status: key === 'outline' ? 'active' : 'pending',
    }))
  }
  return STAGE_KEYS.map((key) => ({ key, status: 'pending' }))
}

export function usePodcastProgress(
  episode: PodcastEpisode | null | undefined
): PodcastProgress {
  const status = (episode?.job_status ?? 'unknown') as EpisodeStatus

  return useMemo(() => {
    const stages = stagesFromStatus(status)
    return {
      stages,
      percent: status === 'completed' ? 100 : null,
      isActive: ACTIVE_EPISODE_STATUSES.includes(status),
    }
  }, [status])
}
