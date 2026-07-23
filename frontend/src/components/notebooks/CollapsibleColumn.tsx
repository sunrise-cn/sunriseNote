'use client'

import { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { ChevronLeft, ChevronRight, LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTranslation } from '@/lib/hooks/use-translation'

interface CollapsibleColumnProps {
  isCollapsed: boolean
  onToggle: () => void
  collapsedIcon: LucideIcon
  collapsedLabel: string
  /** Edge the column collapses toward. Left column (Sources) = 'left', right column (Studio) = 'right'. */
  collapseDirection?: 'left' | 'right'
  /** Optional count badge on the collapsed strip (e.g. in-progress podcast jobs in Studio). */
  collapsedBadgeCount?: number
  children: ReactNode
}

export function CollapsibleColumn({
  isCollapsed,
  onToggle,
  collapsedIcon: CollapsedIcon,
  collapsedLabel,
  collapseDirection = 'left',
  collapsedBadgeCount,
  children,
}: CollapsibleColumnProps) {
  const { t } = useTranslation()
  const isCJK = /[一-龥぀-ヿ가-힯]/.test(collapsedLabel)
  const expandLabel = t('layout.expandColumn', '展开{{name}}', { name: collapsedLabel })

  if (isCollapsed) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              onClick={onToggle}
              className={cn(
                'relative flex flex-col items-center justify-center gap-3',
                'w-12 h-full min-h-0',
                'border rounded-lg',
                'bg-card hover:bg-accent/50',
                'transition-all duration-150',
                'cursor-pointer group',
                'py-6'
              )}
              aria-label={expandLabel}
            >
              <CollapsedIcon className="h-5 w-5 text-muted-foreground group-hover:text-foreground transition-colors flex-shrink-0" />
              <div
                className="text-xs font-medium text-muted-foreground group-hover:text-foreground transition-colors whitespace-nowrap"
                style={{ writingMode: 'vertical-rl', transform: isCJK ? 'none' : 'rotate(180deg)', textOrientation: 'mixed' }}
              >
                {collapsedLabel}
              </div>
              {collapsedBadgeCount !== undefined && collapsedBadgeCount > 0 && (
                <span className="absolute top-2 right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-medium text-primary-foreground">
                  {collapsedBadgeCount}
                </span>
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent side={collapseDirection === 'right' ? 'left' : 'right'}>
            <p>{expandLabel}</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    )
  }

  return (
    <div className="h-full min-h-0 transition-all duration-150">
      {children}
    </div>
  )
}

interface CollapseButtonProps {
  onToggle: () => void
  label: string
  /** Chevron direction: 'left' for the left column, 'right' for the right column (Studio). */
  direction?: 'left' | 'right'
}

// Collapse button for expanded column headers. A real component (not a factory
// returning inline JSX) so the aria-label/tooltip can go through i18n.
export function CollapseButton({ onToggle, label, direction = 'left' }: CollapseButtonProps) {
  const { t } = useTranslation()
  const Chevron = direction === 'right' ? ChevronRight : ChevronLeft
  const collapseLabel = t('layout.collapseColumn', '收起{{name}}', { name: label })

  return (
    <div className="hidden lg:block">
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              onClick={(e) => {
                e.stopPropagation()
                onToggle()
              }}
              className="h-7 w-7 hover:bg-accent"
              aria-label={collapseLabel}
            >
              <Chevron className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>{collapseLabel}</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    </div>
  )
}

// Backward-compatible factory kept for existing callers (SourcesColumn);
// new code should render <CollapseButton> directly.
export function createCollapseButton(
  onToggle: () => void,
  label: string,
  direction: 'left' | 'right' = 'left'
) {
  return <CollapseButton onToggle={onToggle} label={label} direction={direction} />
}
