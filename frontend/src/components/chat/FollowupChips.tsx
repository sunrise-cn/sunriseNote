'use client'

import { useMemo } from 'react'
import { Sparkles } from 'lucide-react'
import { useTranslation } from '@/lib/hooks/use-translation'

interface FollowupChipsProps {
  /** Titles of the sources currently enabled for the chat context. */
  sourceTitles: string[]
  /** Content of the latest completed AI answer (drives message-based prompts). */
  lastAiMessage?: string
  disabled?: boolean
  /** Called with the question text; the parent fills it into the input box. */
  onSelect: (question: string) => void
}

const MAX_TITLE_LENGTH = 12

function truncateTitle(title: string): string {
  return title.length > MAX_TITLE_LENGTH
    ? `${title.slice(0, MAX_TITLE_LENGTH)}…`
    : title
}

/**
 * Follow-up question suggestions shown above the chat input.
 * Pure front-end heuristics (template questions derived from enabled source
 * titles and the latest AI answer); at most 2 chips. Clicking a chip fills
 * the question into the input box instead of sending it directly.
 */
export function FollowupChips({ sourceTitles, lastAiMessage, disabled, onSelect }: FollowupChipsProps) {
  const { t } = useTranslation()

  const suggestions = useMemo(() => {
    const out: string[] = []
    const titles = sourceTitles
      .map((title) => title?.trim())
      .filter((title): title is string => !!title)

    if (lastAiMessage) {
      out.push(t('chatColumn.followup.example', '能就刚才的回答举个具体例子吗？'))
    }
    if (titles.length >= 2) {
      out.push(
        t('chatColumn.followup.compare', '「{{a}}」与「{{b}}」有什么异同？', {
          a: truncateTitle(titles[0]),
          b: truncateTitle(titles[1])
        })
      )
    } else if (titles.length === 1) {
      out.push(
        t('chatColumn.followup.deeper', '详细展开「{{title}}」的要点', {
          title: truncateTitle(titles[0])
        })
      )
    }

    return out.slice(0, 2)
  }, [sourceTitles, lastAiMessage, t])

  if (suggestions.length === 0) return null

  return (
    <div className="flex flex-wrap gap-2" aria-label={t('chatColumn.followup.ariaLabel', '追问建议')}>
      {suggestions.map((question) => (
        <button
          key={question}
          type="button"
          disabled={disabled}
          onClick={() => onSelect(question)}
          className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-card px-3.5 py-1.5 text-xs text-primary transition-colors hover:bg-primary/5 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Sparkles className="h-3 w-3 flex-shrink-0" />
          <span className="text-left">{question}</span>
        </button>
      ))}
    </div>
  )
}
