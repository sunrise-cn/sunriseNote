'use client'

import { FileText, Lightbulb, FileEdit } from 'lucide-react'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger
} from '@/components/ui/tooltip'
import type { ReferenceType } from '@/lib/utils/source-references'
import { useTranslation } from '@/lib/hooks/use-translation'

const CIRCLED_NUMBERS = [
  '①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩',
  '⑪', '⑫', '⑬', '⑭', '⑮', '⑯', '⑰', '⑱', '⑲', '⑳'
]

/** Render 1-20 as a unicode circled number (①②③…), plain digits beyond that. */
export function toCircledNumber(n: number): string {
  return n >= 1 && n <= CIRCLED_NUMBERS.length ? CIRCLED_NUMBERS[n - 1] : String(n)
}

const TYPE_ICONS = {
  source: FileText,
  source_insight: Lightbulb,
  note: FileEdit
} as const

export interface CitationProps {
  number: number
  type: ReferenceType
  id: string
  /** Resolved source/note title; falls back to a type label when missing. */
  title?: string
  onClick: (type: ReferenceType, id: string) => void
}

function useTypeFallbackLabel(type: ReferenceType): string {
  const { t } = useTranslation()
  if (type === 'note') return t('chatColumn.citation.note', '笔记')
  if (type === 'source_insight') return t('chatColumn.citation.insight', '洞察')
  return t('chatColumn.citation.source', '来源')
}

/**
 * Inline superscript citation badge (①②③ style) rendered inside AI answers.
 * Hover shows the source title; click opens the reference detail modal.
 */
export function Citation({ number, type, id, title, onClick }: CitationProps) {
  const fallbackLabel = useTypeFallbackLabel(type)
  const Icon = TYPE_ICONS[type] ?? FileText

  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onClick(type, id)
            }}
            className="mx-[1px] inline-flex h-[15px] min-w-[15px] cursor-pointer items-center justify-center rounded-full bg-primary/10 px-[3px] align-[2px] text-[10px] font-semibold leading-none text-primary transition-colors hover:bg-primary/20"
          >
            {number}
          </button>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-[260px]">
          <span className="inline-flex items-center gap-1.5">
            <Icon className="h-3 w-3 flex-shrink-0" />
            <span className="truncate">{title || fallbackLabel}</span>
          </span>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}

/**
 * Aggregated source chip rendered below an AI answer. The circled number
 * matches the inline Citation badges of the same message.
 */
export function CitationChip({ number, type, id, title, onClick }: CitationProps) {
  const fallbackLabel = useTypeFallbackLabel(type)
  const displayTitle = title || fallbackLabel

  return (
    <button
      type="button"
      title={displayTitle}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        onClick(type, id)
      }}
      className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/20"
    >
      <span aria-hidden="true">{toCircledNumber(number)}</span>
      <span className="max-w-[200px] truncate">{displayTitle}</span>
    </button>
  )
}
