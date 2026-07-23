'use client'

import { useEffect, useMemo } from 'react'
import { usePathname, useRouter } from 'next/navigation'

import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useNotebooks } from '@/lib/hooks/use-notebooks'
import { useCreateDialogs } from '@/lib/hooks/use-create-dialogs'
import { useRecentNotebooksStore } from '@/lib/stores/recent-notebooks-store'
import { useTranslation } from '@/lib/hooks/use-translation'
import { ChevronDown, Plus } from 'lucide-react'
import type { NotebookResponse } from '@/lib/types/api'

const MAX_VISIBLE_TABS = 5

export function NotebookTabsBar() {
  const { t } = useTranslation()
  const pathname = usePathname()
  const router = useRouter()
  const { data: notebooks } = useNotebooks(false)
  const { sunriseNoteDialog } = useCreateDialogs()
  const recentIds = useRecentNotebooksStore((state) => state.recentIds)
  const pushRecent = useRecentNotebooksStore((state) => state.pushRecent)
  const pruneRecents = useRecentNotebooksStore((state) => state.pruneRecents)

  const isNotebookRoute = pathname === '/notebooks' || pathname?.startsWith('/notebooks/')
  const notebookMatch = pathname?.match(/^\/notebooks\/([^/]+)/)
  const currentNotebookId = notebookMatch ? decodeURIComponent(notebookMatch[1]) : null

  // Record visits to a notebook workbench — single writer for the recents list
  useEffect(() => {
    if (currentNotebookId) {
      pushRecent(currentNotebookId)
    }
  }, [currentNotebookId, pushRecent])

  // Self-heal: drop recents whose notebook was deleted or archived elsewhere
  useEffect(() => {
    if (notebooks) {
      pruneRecents(notebooks.map((notebook) => notebook.id))
    }
  }, [notebooks, pruneRecents])

  // Join recents (order) with notebook data; skip ids not (yet) in the list
  const recentNotebooks = useMemo(() => {
    if (!notebooks) return []
    return recentIds
      .map((id) => notebooks.find((notebook) => notebook.id === id))
      .filter((notebook): notebook is NotebookResponse => Boolean(notebook))
  }, [recentIds, notebooks])

  if (!isNotebookRoute) {
    return null
  }

  const visibleTabs = recentNotebooks.slice(0, MAX_VISIBLE_TABS)
  const overflowTabs = recentNotebooks.slice(MAX_VISIBLE_TABS)
  const isLoadingJoin = !notebooks && recentIds.length > 0

  const renderTab = (notebook: NotebookResponse) => {
    const isActive = notebook.id === currentNotebookId
    return (
      <button
        key={notebook.id}
        type="button"
        onClick={() => router.push(`/notebooks/${encodeURIComponent(notebook.id)}`)}
        aria-current={isActive ? 'page' : undefined}
        className={cn(
          'relative flex h-9 shrink-0 items-center gap-2 rounded-full px-3 text-sm transition-colors',
          isActive
            ? 'border border-border bg-card font-medium text-foreground shadow-sm'
            : 'text-muted-foreground hover:bg-muted hover:text-foreground'
        )}
      >
        <span aria-hidden>📓</span>
        <span className="max-w-[160px] truncate">{notebook.name}</span>
        <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs leading-none text-muted-foreground">
          {notebook.source_count}
        </span>
        {isActive && (
          <span className="absolute inset-x-3 -bottom-1.5 h-0.5 rounded-full bg-primary" />
        )}
      </button>
    )
  }

  return (
    <div className="flex h-12 shrink-0 items-center gap-2 border-b bg-background px-4">
      <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {isLoadingJoin
          ? recentIds.slice(0, MAX_VISIBLE_TABS).map((id) => (
              <span
                key={id}
                className="h-9 w-28 shrink-0 animate-pulse rounded-full bg-muted"
              />
            ))
          : visibleTabs.map(renderTab)}

        {overflowTabs.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="h-9 shrink-0 gap-1 rounded-full text-muted-foreground"
              >
                {t('notebookTabs.allNotebooks', '全部笔记本')}
                <ChevronDown className="h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-64">
              {overflowTabs.map((notebook) => (
                <DropdownMenuItem
                  key={notebook.id}
                  onSelect={() => router.push(`/notebooks/${encodeURIComponent(notebook.id)}`)}
                  className="gap-2"
                >
                  <span aria-hidden>📓</span>
                  <span className="flex-1 truncate">{notebook.name}</span>
                  <span className="text-xs text-muted-foreground">{notebook.source_count}</span>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => router.push('/notebooks')} className="gap-2">
                {t('notebookTabs.allNotebooks', '全部笔记本')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <Button
        variant="ghost"
        size="sm"
        onClick={sunriseNoteDialog}
        className="h-9 shrink-0 gap-1 text-primary hover:text-primary"
      >
        <Plus className="h-4 w-4" />
        <span className="hidden sm:inline">{t('common.newNotebook')}</span>
      </Button>
    </div>
  )
}
