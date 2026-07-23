'use client'

import { useMemo, useState } from 'react'
import { NoteResponse } from '@/lib/types/api'
import { ACTIVE_EPISODE_STATUSES, PodcastEpisode } from '@/lib/types/podcasts'
import { usePodcastEpisodes } from '@/lib/hooks/use-podcasts'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Headphones,
  ListChecks,
  MoreVertical,
  PencilLine,
  Plus,
  Sparkles,
  StickyNote,
  Trash2,
} from 'lucide-react'
import { LoadingSpinner } from '@/components/common/LoadingSpinner'
import { EmptyState } from '@/components/common/EmptyState'
import { Badge } from '@/components/ui/badge'
import { NoteEditorDialog } from '@/app/(dashboard)/notebooks/components/NoteEditorDialog'
import { GeneratePodcastDialog } from '@/components/podcasts/GeneratePodcastDialog'
import { PodcastProgressCard } from '@/components/podcasts/PodcastProgressCard'
import { StudioEpisodeCard } from '@/components/podcasts/StudioEpisodeCard'
import { getDateLocale } from '@/lib/utils/date-locale'
import { formatDistanceToNow } from 'date-fns'
import { ContextToggle } from '@/components/common/ContextToggle'
import type { ContextMode } from '@/lib/types/notebook-context'
import type { NoteContextDefault } from '@/lib/utils/source-context'
import { useDeleteNote } from '@/lib/hooks/use-notes'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { CollapsibleColumn, CollapseButton } from '@/components/notebooks/CollapsibleColumn'
import { useNotebookColumnsStore } from '@/lib/stores/notebook-columns-store'
import { useTranslation } from '@/lib/hooks/use-translation'
import { cn } from '@/lib/utils'

type StudioTab = 'all' | 'podcasts' | 'notes'

type StudioListItem =
  | { kind: 'episode'; episode: PodcastEpisode }
  | { kind: 'note'; note: NoteResponse }

interface StudioPanelProps {
  notes?: NoteResponse[]
  isLoading: boolean
  notebookId: string
  contextSelections?: Record<string, ContextMode>
  onContextModeChange?: (noteId: string, mode: ContextMode) => void
  onBulkContextModeChange?: (action: NoteContextDefault) => void
}

const isActiveEpisode = (episode: PodcastEpisode) =>
  ACTIVE_EPISODE_STATUSES.includes(episode.job_status ?? 'unknown')

const episodeDate = (episode: PodcastEpisode) => episode.created ?? ''
const itemDate = (item: StudioListItem) =>
  item.kind === 'episode' ? episodeDate(item.episode) : item.note.updated ?? ''

export function StudioPanel({
  notes,
  isLoading,
  notebookId,
  contextSelections,
  onContextModeChange,
  onBulkContextModeChange,
}: StudioPanelProps) {
  const { t, language } = useTranslation()
  const [activeTab, setActiveTab] = useState<StudioTab>('all')
  const [showPodcastDialog, setShowPodcastDialog] = useState(false)
  const [showAddDialog, setShowAddDialog] = useState(false)
  const [editingNote, setEditingNote] = useState<NoteResponse | null>(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [noteToDelete, setNoteToDelete] = useState<string | null>(null)

  const deleteNote = useDeleteNote()
  const { episodes, isLoading: episodesLoading } = usePodcastEpisodes()

  // Collapsible column state
  const { studioCollapsed, toggleStudio } = useNotebookColumnsStore()
  const studioLabel = t('layout.studio', '产出')

  // Notebook scoping: episodes generated after BE-1 carry `notebook_id` and
  // are shown only in their own notebook. Legacy episodes predate that column
  // (notebook_id is NULL — they were never associated), so they stay visible
  // in every notebook rather than disappearing from the Studio feed.
  const visibleEpisodes = useMemo(
    () =>
      episodes.filter(
        (episode) => !episode.notebook_id || episode.notebook_id === notebookId
      ),
    [episodes, notebookId]
  )

  // In-progress podcasts are pinned to the top of the feed (newest first).
  const activeEpisodes = useMemo(
    () =>
      visibleEpisodes
        .filter(isActiveEpisode)
        .sort((a, b) => episodeDate(b).localeCompare(episodeDate(a))),
    [visibleEpisodes]
  )

  // Completed/failed episodes stay in chronological order — failed jobs must
  // not sink out of sight.
  const finishedEpisodes = useMemo(
    () =>
      visibleEpisodes
        .filter((episode) => !isActiveEpisode(episode))
        .sort((a, b) => episodeDate(b).localeCompare(episodeDate(a))),
    [visibleEpisodes]
  )

  const sortedNotes = useMemo(
    () => [...(notes ?? [])].sort((a, b) => (b.updated ?? '').localeCompare(a.updated ?? '')),
    [notes]
  )

  const podcastCount = visibleEpisodes.length
  const noteCount = sortedNotes.length

  const listItems = useMemo<StudioListItem[]>(() => {
    if (activeTab === 'podcasts') {
      return [
        ...activeEpisodes.map((episode): StudioListItem => ({ kind: 'episode', episode })),
        ...finishedEpisodes.map((episode): StudioListItem => ({ kind: 'episode', episode })),
      ]
    }
    if (activeTab === 'notes') {
      return sortedNotes.map((note): StudioListItem => ({ kind: 'note', note }))
    }
    // "All": active podcasts pinned on top, everything else merged by date desc.
    const rest: StudioListItem[] = [
      ...finishedEpisodes.map((episode): StudioListItem => ({ kind: 'episode', episode })),
      ...sortedNotes.map((note): StudioListItem => ({ kind: 'note', note })),
    ].sort((a, b) => itemDate(b).localeCompare(itemDate(a)))
    return [
      ...activeEpisodes.map((episode): StudioListItem => ({ kind: 'episode', episode })),
      ...rest,
    ]
  }, [activeTab, activeEpisodes, finishedEpisodes, sortedNotes])

  const tabCount =
    activeTab === 'podcasts'
      ? podcastCount
      : activeTab === 'notes'
        ? noteCount
        : podcastCount + noteCount

  const openNewNoteDialog = () => {
    setEditingNote(null)
    setShowAddDialog(true)
  }

  const handleDeleteClick = (noteId: string) => {
    setNoteToDelete(noteId)
    setDeleteDialogOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (!noteToDelete) return

    try {
      await deleteNote.mutateAsync(noteToDelete)
      setDeleteDialogOpen(false)
      setNoteToDelete(null)
    } catch (error) {
      console.error('Failed to delete note:', error)
    }
  }

  const tabs: { value: StudioTab; label: string; count: number }[] = [
    { value: 'all', label: t('studio.tabs.all', '全部'), count: podcastCount + noteCount },
    { value: 'podcasts', label: t('studio.tabs.podcasts', '播客'), count: podcastCount },
    { value: 'notes', label: t('studio.tabs.notes', '笔记'), count: noteCount },
  ]

  const renderEmpty = () => {
    if (activeTab === 'podcasts') {
      return (
        <EmptyState
          icon={Headphones}
          title={t('studio.empty.noPodcasts', '暂无播客')}
          description={t('studio.empty.noPodcastsDesc', '生成第一期播客，把资料变成可听的节目')}
          action={
            <Button size="sm" onClick={() => setShowPodcastDialog(true)}>
              <Headphones className="h-4 w-4 mr-2" />
              {t('studio.empty.firstPodcast', '生成第一期播客')}
            </Button>
          }
        />
      )
    }
    if (activeTab === 'notes') {
      return (
        <EmptyState
          icon={StickyNote}
          title={t('notebooks.noNotesYet')}
          description={t('sources.createFirstNote')}
          action={
            <Button size="sm" variant="outline" onClick={openNewNoteDialog}>
              <PencilLine className="h-4 w-4 mr-2" />
              {t('studio.newNote', '新建笔记')}
            </Button>
          }
        />
      )
    }
    return (
      <EmptyState
        icon={Sparkles}
        title={t('studio.empty.title', '还没有产出')}
        description={t('studio.empty.desc', '生成播客或撰写笔记，把研究沉淀为成果')}
        action={
          <div className="flex items-center justify-center gap-2">
            <Button size="sm" onClick={() => setShowPodcastDialog(true)}>
              <Headphones className="h-4 w-4 mr-2" />
              {t('studio.generatePodcast', '生成播客')}
            </Button>
            <Button size="sm" variant="outline" onClick={openNewNoteDialog}>
              <PencilLine className="h-4 w-4 mr-2" />
              {t('studio.newNote', '新建笔记')}
            </Button>
          </div>
        }
      />
    )
  }

  const renderNote = (note: NoteResponse) => (
    <div
      key={note.id}
      className="p-3 border rounded-xl bg-card card-hover group relative cursor-pointer"
      onClick={() => setEditingNote(note)}
    >
      <div className="flex items-center gap-2 mb-2">
        <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md bg-muted">
          <PencilLine className="h-3.5 w-3.5 text-muted-foreground" />
        </div>
        {note.title && (
          <h4 className="flex-1 min-w-0 truncate text-sm font-semibold">{note.title}</h4>
        )}
        <Badge
          variant="secondary"
          className={cn(
            'flex-shrink-0 text-xs',
            note.note_type === 'ai' && 'bg-primary/5 text-primary border-transparent'
          )}
        >
          {note.note_type === 'ai' ? t('common.aiGenerated') : t('common.human')}
        </Badge>

        {/* Ellipsis menu: context toggle + delete */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
              onClick={(e) => e.stopPropagation()}
            >
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            {onContextModeChange && contextSelections?.[note.id] && (
              <div
                className="flex items-center justify-between gap-2 px-2 py-1.5"
                onClick={(e) => e.stopPropagation()}
              >
                <span className="text-xs text-muted-foreground">
                  {t('studio.note.context', '对话上下文')}
                </span>
                <ContextToggle
                  mode={contextSelections[note.id]}
                  hasInsights={false}
                  onChange={(mode) => onContextModeChange(note.id, mode)}
                />
              </div>
            )}
            <DropdownMenuItem
              onClick={(e) => {
                e.stopPropagation()
                handleDeleteClick(note.id)
              }}
              className="text-destructive focus:text-destructive"
            >
              <Trash2 className="h-4 w-4 mr-2" />
              {t('notebooks.deleteNote')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {note.content && (
        <p className="text-sm text-muted-foreground line-clamp-3 break-all">{note.content}</p>
      )}

      <div className="mt-2 flex items-center justify-end">
        <span className="text-xs text-muted-foreground">
          {formatDistanceToNow(new Date(note.updated), {
            addSuffix: true,
            locale: getDateLocale(language),
          })}
        </span>
      </div>
    </div>
  )

  const renderItem = (item: StudioListItem) => {
    if (item.kind === 'note') {
      return renderNote(item.note)
    }
    return isActiveEpisode(item.episode) ? (
      <PodcastProgressCard key={item.episode.id} episode={item.episode} variant="full" />
    ) : (
      <StudioEpisodeCard key={item.episode.id} episode={item.episode} />
    )
  }

  return (
    <>
      <CollapsibleColumn
        isCollapsed={studioCollapsed}
        onToggle={toggleStudio}
        collapsedIcon={Sparkles}
        collapsedLabel={studioLabel}
        collapseDirection="right"
        collapsedBadgeCount={activeEpisodes.length}
      >
        <Card className="h-full flex flex-col flex-1 overflow-hidden">
          <CardHeader className="pb-3 flex-shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <CardTitle className="text-lg whitespace-nowrap">
                  {t('studio.title', '产出 Studio')}
                </CardTitle>
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                  {tabCount}
                </span>
              </div>
              <CollapseButton onToggle={toggleStudio} label={studioLabel} direction="right" />
            </div>
          </CardHeader>

          {/* Action buttons: generate podcast / new note / more (coming soon) */}
          <div className="flex gap-2 px-6 pb-3 flex-shrink-0">
            <Button className="flex-1" onClick={() => setShowPodcastDialog(true)}>
              <Headphones className="h-4 w-4 mr-1.5" />
              {t('studio.generatePodcast', '生成播客')}
            </Button>
            <Button variant="outline" className="flex-1" onClick={openNewNoteDialog}>
              <PencilLine className="h-4 w-4 mr-1.5" />
              {t('studio.newNote', '新建笔记')}
            </Button>
            <span title={t('studio.moreComingSoon', '更多能力 · 即将推出')}>
              <Button variant="outline" size="icon" disabled className="border-dashed">
                <Plus className="h-4 w-4" />
              </Button>
            </span>
          </div>

          {/* Filter tabs + bulk note context menu */}
          <div className="flex items-center gap-1 px-6 pb-3 flex-shrink-0" role="tablist">
            {tabs.map((tab) => (
              <button
                key={tab.value}
                role="tab"
                aria-selected={activeTab === tab.value}
                onClick={() => setActiveTab(tab.value)}
                className={cn(
                  'rounded-full px-3 py-1 text-xs transition-colors',
                  activeTab === tab.value
                    ? 'bg-primary text-primary-foreground font-medium'
                    : 'border bg-card text-muted-foreground hover:text-foreground hover:border-foreground/20'
                )}
              >
                {tab.label} {tab.count}
              </button>
            ))}
            {onBulkContextModeChange && noteCount > 0 && activeTab !== 'podcasts' && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-auto h-7 w-7 p-0"
                    title={t('sources.bulkContext')}
                  >
                    <ListChecks className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => onBulkContextModeChange('include')}>
                    {t('sources.includeAllInContext')}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onBulkContextModeChange('exclude')}>
                    {t('sources.excludeAllFromContext')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>

          <CardContent className="flex-1 overflow-y-auto min-h-0">
            {isLoading || episodesLoading ? (
              <div className="flex items-center justify-center py-8">
                <LoadingSpinner />
              </div>
            ) : listItems.length === 0 ? (
              renderEmpty()
            ) : (
              <div className="space-y-3">{listItems.map(renderItem)}</div>
            )}
          </CardContent>
        </Card>
      </CollapsibleColumn>

      {/* defaultNotebookId prefills the current notebook (added to
          GeneratePodcastDialog by the podcast batch, redesign-plan item 16). */}
      <GeneratePodcastDialog
        open={showPodcastDialog}
        onOpenChange={setShowPodcastDialog}
        defaultNotebookId={notebookId}
      />

      <NoteEditorDialog
        open={showAddDialog || Boolean(editingNote)}
        onOpenChange={(open) => {
          if (!open) {
            setShowAddDialog(false)
            setEditingNote(null)
          } else {
            setShowAddDialog(true)
          }
        }}
        notebookId={notebookId}
        note={editingNote ?? undefined}
      />

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title={t('notebooks.deleteNote')}
        description={t('notebooks.deleteNoteConfirm')}
        confirmText={t('common.delete')}
        onConfirm={handleDeleteConfirm}
        isLoading={deleteNote.isPending}
        confirmVariant="destructive"
      />
    </>
  )
}
