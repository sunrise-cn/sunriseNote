'use client'

import { useRouter } from 'next/navigation'
import { NotebookResponse } from '@/lib/types/api'
import { Button } from '@/components/ui/button'
import { Archive, ArchiveRestore, Trash2 } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { useUpdateNotebook } from '@/lib/hooks/use-notebooks'
import { NotebookDeleteDialog } from './NotebookDeleteDialog'
import { useState } from 'react'
import { useTranslation } from '@/lib/hooks/use-translation'
import { getDateLocale } from '@/lib/utils/date-locale'
import { cn } from '@/lib/utils'

interface NotebookCardProps {
  notebook: NotebookResponse
}

export function NotebookCard({ notebook }: NotebookCardProps) {
  const { t, language } = useTranslation()
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const router = useRouter()
  const updateNotebook = useUpdateNotebook()

  const handleArchiveToggle = (e: React.MouseEvent) => {
    e.stopPropagation()
    updateNotebook.mutate({
      id: notebook.id,
      data: { archived: !notebook.archived }
    })
  }

  const handleDeleteClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    setShowDeleteDialog(true)
  }

  const handleCardClick = () => {
    // Remember the landing notebook for smart landing on `/` (see draft/09 §1.1)
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('sn.lastNotebookId', notebook.id)
    }
    router.push(`/notebooks/${encodeURIComponent(notebook.id)}`)
  }

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        onClick={handleCardClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            handleCardClick()
          }
        }}
        className={cn(
          'group relative flex h-[150px] cursor-pointer flex-col rounded-xl border bg-card p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md',
          notebook.archived && 'bg-muted/50 opacity-75 shadow-none'
        )}
      >
        {/* Hover-revealed actions */}
        <div className="absolute right-2 top-2 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={handleArchiveToggle}
            title={notebook.archived ? t('notebooks.unarchive') : t('notebooks.archive')}
            aria-label={notebook.archived ? t('notebooks.unarchive') : t('notebooks.archive')}
          >
            {notebook.archived ? (
              <ArchiveRestore className="h-4 w-4" />
            ) : (
              <Archive className="h-4 w-4" />
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 hover:text-destructive"
            onClick={handleDeleteClick}
            title={t('common.delete')}
            aria-label={t('common.delete')}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>

        <div className="text-[28px] leading-none">📓</div>
        <h3 className="mt-2 truncate text-[15px] font-semibold transition-colors group-hover:text-primary">
          {notebook.name}
        </h3>
        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
          {notebook.description || t('chat.noDescription')}
        </p>

        <div className="mt-auto flex items-center gap-1.5 pt-3 text-[11px] text-muted-foreground">
          <span className="rounded-md bg-muted px-1.5 py-0.5">
            {t('notebooks.sourcesCount', '{{count}} 来源', { count: notebook.source_count })}
          </span>
          <span className="rounded-md bg-muted px-1.5 py-0.5">
            {t('notebooks.notesCount', '{{count}} 笔记', { count: notebook.note_count })}
          </span>
          <span className="ml-auto shrink-0">
            {formatDistanceToNow(new Date(notebook.updated), {
              addSuffix: true,
              locale: getDateLocale(language)
            })}
          </span>
        </div>
      </div>

      <NotebookDeleteDialog
        open={showDeleteDialog}
        onOpenChange={setShowDeleteDialog}
        notebookId={notebook.id}
        notebookName={notebook.name}
      />
    </>
  )
}
