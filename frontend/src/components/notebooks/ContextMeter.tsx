'use client'

import { Layers } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTranslation } from '@/lib/hooks/use-translation'
import { useModels, useModelDefaults } from '@/lib/hooks/use-models'
import { useNotebookContextStore } from '@/lib/stores/notebook-context-store'
import { getContextWindow, formatTokenCount } from '@/lib/utils/model-context'
import type { ContextMode } from '@/lib/types/notebook-context'

interface ContextMeterProps {
  notebookId: string
  /** Source id → context mode; the count of non-'off' entries drives "已开启 N 个来源". */
  contextSelections: Record<string, ContextMode>
  /**
   * Optional explicit chat-model name for the window denominator. When omitted,
   * the meter resolves the workspace default chat model from the models API.
   */
  modelName?: string | null
  className?: string
}

/**
 * Fixed footer card of the sources column: how many sources feed the chat
 * context and roughly how much of the model's context window they consume.
 *
 * Both numbers are estimates: the numerator comes from the last context build
 * (tiktoken estimate, pushed into the notebook-context store by the chat
 * column), the denominator from a frontend lookup table keyed by model name —
 * hence the 「约」 wording. When no build has run yet the token figure and the
 * window bar degrade away, leaving just the source count (review P2 / draft §7.3).
 */
export function ContextMeter({
  notebookId,
  contextSelections,
  modelName,
  className,
}: ContextMeterProps) {
  const { t, language } = useTranslation()
  const stats = useNotebookContextStore((s) => s.stats[notebookId])
  const { data: models } = useModels()
  const { data: modelDefaults } = useModelDefaults()

  const enabledCount = Object.values(contextSelections).filter((m) => m !== 'off').length

  const resolvedModelName =
    modelName ??
    models?.find((m) => m.id === modelDefaults?.default_chat_model)?.name ??
    null
  const contextWindow = getContextWindow(resolvedModelName)

  const used = typeof stats?.tokenCount === 'number' && stats.tokenCount > 0 ? stats.tokenCount : null
  const ratio = used !== null ? used / contextWindow : null
  const barColor =
    ratio === null
      ? 'bg-primary'
      : ratio >= 1
        ? 'bg-destructive'
        : ratio > 0.85
          ? 'bg-warning'
          : 'bg-primary'

  const fmt = (v: number) => formatTokenCount(v, language)

  return (
    <div
      className={cn(
        'mt-auto bg-primary/5 border border-primary/20 rounded-xl p-3',
        className
      )}
    >
      <div className="flex items-center gap-1.5">
        <Layers className="h-4 w-4 text-primary flex-shrink-0" />
        <span className="text-sm font-semibold text-primary truncate">
          {used !== null
            ? t('sources.contextUsageTitle', '已开启 {{count}} 个来源 · 约 {{tokens}} tokens', {
                count: enabledCount,
                tokens: fmt(used),
              })
            : t('sources.contextUsageTitleNoTokens', '已开启 {{count}} 个来源', {
                count: enabledCount,
              })}
        </span>
      </div>

      <p className="text-xs text-muted-foreground mt-1">
        {t('sources.contextUsageHint', '开关开启的资料才会进入对话上下文，关闭后立即移除。')}
      </p>

      {used !== null && ratio !== null && (
        <>
          <div className="h-1.5 rounded-full bg-primary/15 overflow-hidden mt-2">
            <div
              className={cn('h-full rounded-full transition-all duration-300', barColor)}
              style={{ width: `${Math.min(ratio * 100, 100)}%` }}
            />
          </div>
          <div className="flex items-center justify-between gap-2 mt-1">
            <span className="text-xs text-muted-foreground">
              {t('sources.contextWindowLabel', '上下文窗口')}
            </span>
            <span className="text-xs tabular-nums text-muted-foreground">
              {t('sources.contextWindowUsage', '约 {{used}} / {{max}}', {
                used: fmt(used),
                max: fmt(contextWindow),
              })}
            </span>
          </div>
          {ratio >= 1 ? (
            <p className="text-xs text-destructive mt-1">
              {t('sources.contextOverLimit', '已超出上下文窗口，发送时将自动截断较早的内容')}
            </p>
          ) : ratio > 0.85 ? (
            <p className="text-xs text-warning mt-1">
              {t('sources.contextNearLimit', '接近上下文上限，建议关闭部分来源或改用「仅洞察」模式')}
            </p>
          ) : null}
        </>
      )}
    </div>
  )
}
