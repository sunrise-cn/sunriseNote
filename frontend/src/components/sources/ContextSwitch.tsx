'use client'

import { Switch } from '@/components/ui/switch'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { includedMode } from '@/lib/utils/source-context'
import type { ContextMode } from '@/lib/types/notebook-context'
import { useTranslation } from '@/lib/hooks/use-translation'

/**
 * Binary on/off replacement for the three-state ContextToggle on the reworked
 * source row. The underlying model stays tri-state:
 *
 * - on  → the source's "included" mode: a previously used mode restored from
 *         per-source localStorage when still valid, otherwise `includedMode()`
 *         (insights when the source has them, else full) — same default as
 *         today (review E-7).
 * - off → 'off'; the previous included mode is remembered for next time.
 *
 * The insights/full refinement stays reachable via the mode marker rendered in
 * SourceCard's status line, which persists through `rememberSourceContextMode`.
 */

const LAST_MODE_STORAGE_PREFIX = 'sn.sourceContextLastMode.'

/** Persist the mode a source was last included with ('insights' | 'full'). */
export function rememberSourceContextMode(sourceId: string, mode: ContextMode): void {
  if (mode !== 'insights' && mode !== 'full') return
  try {
    window.localStorage.setItem(LAST_MODE_STORAGE_PREFIX + sourceId, mode)
  } catch {
    // Storage unavailable (private mode etc.) — the default kicks in next time.
  }
}

function readLastMode(sourceId: string, hasInsights: boolean): ContextMode | null {
  try {
    const raw = window.localStorage.getItem(LAST_MODE_STORAGE_PREFIX + sourceId)
    if (raw === 'full') return 'full'
    // Don't resurrect 'insights' for a source that no longer has insights.
    if (raw === 'insights' && hasInsights) return 'insights'
  } catch {
    // Ignore — fall through to the default.
  }
  return null
}

interface ContextSwitchProps {
  sourceId: string
  mode: ContextMode
  insightsCount: number
  /** Processing/failed sources can't enter the context yet. */
  disabled?: boolean
  disabledReason?: string
  onChange: (mode: ContextMode) => void
  className?: string
}

export function ContextSwitch({
  sourceId,
  mode,
  insightsCount,
  disabled = false,
  disabledReason,
  onChange,
  className,
}: ContextSwitchProps) {
  const { t } = useTranslation()
  const checked = mode !== 'off'
  const hasInsights = insightsCount > 0

  const handleCheckedChange = (next: boolean) => {
    if (next) {
      onChange(readLastMode(sourceId, hasInsights) ?? includedMode(insightsCount))
    } else {
      rememberSourceContextMode(sourceId, mode)
      onChange('off')
    }
  }

  const switchEl = (
    <Switch
      checked={checked}
      disabled={disabled}
      onCheckedChange={handleCheckedChange}
      onClick={(e) => e.stopPropagation()}
      aria-label={t('sources.contextToggleAria', '加入或移出对话上下文')}
      className={className}
    />
  )

  const tooltipText = disabled ? disabledReason : t('sources.contextToggleAria', '加入或移出对话上下文')
  if (!tooltipText) return switchEl

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          {/* Disabled switches fire no pointer events; the span keeps the
              tooltip reachable. Clicking must never bubble to the card. */}
          <span
            className={cn('inline-flex', disabled && 'cursor-not-allowed')}
            onClick={(e) => e.stopPropagation()}
          >
            {switchEl}
          </span>
        </TooltipTrigger>
        <TooltipContent>
          <p className="text-xs">{tooltipText}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
