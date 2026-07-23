'use client'

import { useEffect, useMemo } from 'react'
import { useNotebookChat } from '@/lib/hooks/useNotebookChat'
import { useNotes } from '@/lib/hooks/use-notes'
import { usePodcastEpisodes } from '@/lib/hooks/use-podcasts'
import { useNotebookColumnsStore } from '@/lib/stores/notebook-columns-store'
import { useNotebookContextStore } from '@/lib/stores/notebook-context-store'
import { ChatPanel } from '@/components/source/ChatPanel'
import { PodcastProgressCard } from '@/components/podcasts/PodcastProgressCard'
import { LoadingSpinner } from '@/components/common/LoadingSpinner'
import { Card, CardContent } from '@/components/ui/card'
import { AlertCircle } from 'lucide-react'
import type { ContextSelections } from '@/lib/types/notebook-context'
import { useTranslation } from '@/lib/hooks/use-translation'
import { SourceListResponse } from '@/lib/types/api'
import { ACTIVE_EPISODE_STATUSES } from '@/lib/types/podcasts'

interface ChatColumnProps {
  notebookId: string
  contextSelections: ContextSelections
  sources: SourceListResponse[]
  sourcesLoading: boolean
}

export function ChatColumn({ notebookId, contextSelections, sources, sourcesLoading }: ChatColumnProps) {
  const { t } = useTranslation()

  // Fetch notes for this notebook
  const { data: notes = [], isLoading: notesLoading } = useNotes(notebookId)

  // Initialize notebook chat hook
  const chat = useNotebookChat({
    notebookId,
    sources,
    notes,
    contextSelections
  })

  // Column collapse controls: the context pill expands the sources column,
  // the inline podcast card link expands the studio column. On mobile both
  // also switch the active tab (desktop rendering ignores mobileActiveTab).
  const setSourcesCollapsed = useNotebookColumnsStore((state) => state.setSources)
  const setStudioCollapsed = useNotebookColumnsStore((state) => state.setStudio)
  const setMobileActiveTab = useNotebookColumnsStore((state) => state.setMobileActiveTab)

  const handleExpandSources = () => {
    setSourcesCollapsed(false)
    setMobileActiveTab('sources')
  }

  const handleOpenStudio = () => {
    setStudioCollapsed(false)
    setMobileActiveTab('studio')
  }

  // Publish context size so the sources column usage meter stays in sync
  const setContextStats = useNotebookContextStore((state) => state.setStats)
  useEffect(() => {
    setContextStats(notebookId, {
      tokenCount: chat.tokenCount,
      charCount: chat.charCount
    })
  }, [notebookId, chat.tokenCount, chat.charCount, setContextStats])

  // Sources enabled for the chat context (insights or full mode)
  const enabledSources = useMemo(
    () =>
      sources.filter((source) => {
        const mode = contextSelections.sources[source.id]
        return mode === 'insights' || mode === 'full'
      }),
    [sources, contextSelections]
  )

  // `${type}:${id}` → title map for citation tooltips and source chips
  const referenceTitles = useMemo(() => {
    const map: Record<string, string> = {}
    sources.forEach((source) => {
      if (source.title) map[`source:${source.id}`] = source.title
    })
    notes.forEach((note) => {
      if (note.title) map[`note:${note.id}`] = note.title
    })
    return map
  }, [sources, notes])

  // Active podcast tasks surface as inline progress cards at the top of the
  // message flow. Episodes of this notebook plus legacy NULL-notebook ones.
  const { episodes } = usePodcastEpisodes()
  const activeEpisodes = useMemo(
    () =>
      episodes
        .filter((episode) => {
          const status = episode.job_status ?? 'unknown'
          if (!ACTIVE_EPISODE_STATUSES.includes(status)) return false
          return episode.notebook_id == null || episode.notebook_id === notebookId
        })
        .slice(0, 2),
    [episodes, notebookId]
  )

  const messageFlowHeader = activeEpisodes.length > 0 ? (
    <div className="space-y-2">
      {activeEpisodes.map((episode) => (
        <PodcastProgressCard
          key={episode.id}
          episode={episode}
          variant="inline"
          onOpenStudio={handleOpenStudio}
        />
      ))}
    </div>
  ) : null

  // Show loading state while sources/notes are being fetched
  if (sourcesLoading || notesLoading) {
    return (
      <Card className="h-full flex flex-col">
        <CardContent className="flex-1 flex items-center justify-center">
          <LoadingSpinner size="lg" />
        </CardContent>
      </Card>
    )
  }

  // Show error state if data fetch failed (unlikely but good to handle)
  if (!sources && !notes) {
    return (
      <Card className="h-full flex flex-col">
        <CardContent className="flex-1 flex items-center justify-center">
          <div className="text-center text-muted-foreground">
            <AlertCircle className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p className="text-sm">{t('chat.unableToLoadChat')}</p>
            <p className="text-xs mt-2">{t('common.refreshPage') || 'Please try refreshing the page'}</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <ChatPanel
      contextType="notebook"
      messages={chat.messages}
      isStreaming={chat.isSending}
      contextIndicators={null}
      onSendMessage={(message, modelOverride) => chat.sendMessage(message, modelOverride)}
      modelOverride={chat.currentSession?.model_override ?? chat.pendingModelOverride ?? undefined}
      onModelChange={(model) => chat.setModelOverride(model ?? null)}
      sessions={chat.sessions}
      currentSessionId={chat.currentSessionId}
      onCreateSession={(title) => chat.createSession(title)}
      onSelectSession={chat.switchSession}
      onUpdateSession={(sessionId, title) => chat.updateSession(sessionId, { title })}
      onDeleteSession={chat.deleteSession}
      loadingSessions={chat.loadingSessions}
      notebookId={notebookId}
      notebookContextPill={{
        sourcesEnabled: enabledSources.length,
        tokenCount: chat.tokenCount,
        onExpandSources: handleExpandSources
      }}
      referenceTitles={referenceTitles}
      messageFlowHeader={messageFlowHeader}
      followupSourceTitles={enabledSources
        .map((source) => source.title)
        .filter((sourceTitle): sourceTitle is string => !!sourceTitle)}
    />
  )
}
