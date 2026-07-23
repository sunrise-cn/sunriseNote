import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ReactNode } from 'react'
import { ChatColumn } from './ChatColumn'
import { useNotes } from '@/lib/hooks/use-notes'
import { useNotebookChat } from '@/lib/hooks/useNotebookChat'
import { usePodcastEpisodes } from '@/lib/hooks/use-podcasts'

// Mock the hooks
vi.mock('@/lib/hooks/use-notes')
vi.mock('@/lib/hooks/useNotebookChat')
vi.mock('@/lib/hooks/use-podcasts')

// Shared mock state (hoisted so vi.mock factories can reference it)
const h = vi.hoisted(() => ({
  setStatsMock: vi.fn(),
  setSourcesMock: vi.fn(),
  setStudioMock: vi.fn(),
  setMobileTabMock: vi.fn(),
  podcastCardProps: [] as Array<Record<string, unknown>>,
}))

vi.mock('@/lib/stores/notebook-context-store', () => ({
  useNotebookContextStore: (selector: (state: { setStats: typeof h.setStatsMock }) => unknown) =>
    selector({ setStats: h.setStatsMock }),
}))

vi.mock('@/lib/stores/notebook-columns-store', () => ({
  useNotebookColumnsStore: (
    selector: (state: {
      setSources: typeof h.setSourcesMock
      setStudio: typeof h.setStudioMock
      setMobileActiveTab: typeof h.setMobileTabMock
    }) => unknown
  ) =>
    selector({
      setSources: h.setSourcesMock,
      setStudio: h.setStudioMock,
      setMobileActiveTab: h.setMobileTabMock,
    }),
}))

// Contract component from the Studio agent; mocked until it lands.
vi.mock('@/components/podcasts/PodcastProgressCard', () => ({
  PodcastProgressCard: (props: Record<string, unknown> & { episode: { id: string } }) => {
    h.podcastCardProps.push(props)
    return <div data-testid="podcast-progress-card" data-episode-id={props.episode.id} />
  },
}))

// Capture ChatPanel props so we can assert what ChatColumn passes down.
const chatPanelProps: { current?: Record<string, unknown> } = {}
vi.mock('@/components/source/ChatPanel', () => ({
  ChatPanel: (props: Record<string, unknown>) => {
    chatPanelProps.current = props
    return <div data-testid="chat-panel">{props.messageFlowHeader as ReactNode}</div>
  },
}))

// Type-safe mock factory for useNotes hook
function createNotesMock(overrides: { isLoading?: boolean } = {}) {
  return {
    data: [],
    isLoading: overrides.isLoading ?? false,
  } as unknown as ReturnType<typeof useNotes>
}

// Type-safe mock factory for useNotebookChat hook
function createChatMock(overrides: { tokenCount?: number; charCount?: number } = {}) {
  return {
    messages: [],
    isSending: false,
    tokenCount: overrides.tokenCount ?? 0,
    charCount: overrides.charCount ?? 0,
    sessions: [],
    currentSessionId: null,
  } as unknown as ReturnType<typeof useNotebookChat>
}

function mockEpisodes(episodes: Array<Record<string, unknown>> = []) {
  vi.mocked(usePodcastEpisodes).mockReturnValue({
    episodes,
  } as unknown as ReturnType<typeof usePodcastEpisodes>)
}

describe('ChatColumn', () => {
  const baseProps = {
    notebookId: 'test-notebook',
    contextSelections: {
      sources: {},
      notes: {}
    },
    sources: [],
  }

  beforeEach(() => {
    vi.clearAllMocks()
    h.podcastCardProps.length = 0
    chatPanelProps.current = undefined
    mockEpisodes([])
  })

  it('shows loading spinner when fetching data', () => {
    vi.mocked(useNotes).mockReturnValue(createNotesMock({ isLoading: true }))
    vi.mocked(useNotebookChat).mockReturnValue(createChatMock())

    render(<ChatColumn {...baseProps} sourcesLoading={true} />)

    // Should show loading spinner
    expect(screen.getByTestId('loading-spinner')).toBeInTheDocument()
  })

  it('renders chat panel when data is loaded', () => {
    vi.mocked(useNotes).mockReturnValue(createNotesMock({ isLoading: false }))
    vi.mocked(useNotebookChat).mockReturnValue(createChatMock())

    render(<ChatColumn {...baseProps} sourcesLoading={false} />)

    // Should show chat panel
    expect(screen.getByTestId('chat-panel')).toBeInTheDocument()
  })

  it('publishes token/char counts to the shared notebook-context store', () => {
    vi.mocked(useNotes).mockReturnValue(createNotesMock())
    vi.mocked(useNotebookChat).mockReturnValue(createChatMock({ tokenCount: 1234, charCount: 5678 }))

    render(<ChatColumn {...baseProps} sourcesLoading={false} />)

    expect(h.setStatsMock).toHaveBeenCalledWith('test-notebook', {
      tokenCount: 1234,
      charCount: 5678,
    })
  })

  it('passes a context pill counting only enabled sources', () => {
    vi.mocked(useNotes).mockReturnValue(createNotesMock())
    vi.mocked(useNotebookChat).mockReturnValue(createChatMock({ tokenCount: 1234 }))

    const sources = [
      { id: 's1', title: 'Alpha' },
      { id: 's2', title: 'Beta' },
      { id: 's3', title: 'Gamma' },
    ]
    const contextSelections = {
      sources: { s1: 'full', s2: 'insights', s3: 'off' },
      notes: {},
    }

    render(
      <ChatColumn
        {...baseProps}
        sources={sources as never}
        contextSelections={contextSelections as never}
        sourcesLoading={false}
      />
    )

    const pill = chatPanelProps.current?.notebookContextPill as {
      sourcesEnabled: number
      tokenCount: number
      onExpandSources: () => void
    }
    expect(pill.sourcesEnabled).toBe(2)
    expect(pill.tokenCount).toBe(1234)

    // Clicking the pill expands the (possibly collapsed) sources column
    // and switches the mobile tab to sources.
    pill.onExpandSources()
    expect(h.setSourcesMock).toHaveBeenCalledWith(false)
    expect(h.setMobileTabMock).toHaveBeenCalledWith('sources')

    // Reference titles and follow-up heuristics only include enabled items
    expect(chatPanelProps.current?.referenceTitles).toEqual({
      'source:s1': 'Alpha',
      'source:s2': 'Beta',
      'source:s3': 'Gamma',
    })
    expect(chatPanelProps.current?.followupSourceTitles).toEqual(['Alpha', 'Beta'])
  })

  it('embeds inline podcast cards for active episodes of this notebook and legacy NULL ones', () => {
    vi.mocked(useNotes).mockReturnValue(createNotesMock())
    vi.mocked(useNotebookChat).mockReturnValue(createChatMock())
    mockEpisodes([
      { id: 'e1', job_status: 'running', notebook_id: 'test-notebook' },
      { id: 'e2', job_status: 'pending', notebook_id: null },
      { id: 'e3', job_status: 'running', notebook_id: 'other-notebook' },
      { id: 'e4', job_status: 'completed', notebook_id: 'test-notebook' },
    ])

    render(<ChatColumn {...baseProps} sourcesLoading={false} />)

    const cards = screen.getAllByTestId('podcast-progress-card')
    expect(cards.map((card) => card.getAttribute('data-episode-id'))).toEqual(['e1', 'e2'])

    // Cards use the inline variant and expand the studio column on click-through
    expect(h.podcastCardProps[0]?.variant).toBe('inline')
    ;(h.podcastCardProps[0]?.onOpenStudio as () => void)()
    expect(h.setStudioMock).toHaveBeenCalledWith(false)
    expect(h.setMobileTabMock).toHaveBeenCalledWith('studio')
  })

  it('renders no podcast card when nothing is active', () => {
    vi.mocked(useNotes).mockReturnValue(createNotesMock())
    vi.mocked(useNotebookChat).mockReturnValue(createChatMock())
    mockEpisodes([{ id: 'e4', job_status: 'completed', notebook_id: 'test-notebook' }])

    render(<ChatColumn {...baseProps} sourcesLoading={false} />)

    expect(screen.queryByTestId('podcast-progress-card')).not.toBeInTheDocument()
    expect(chatPanelProps.current?.messageFlowHeader).toBeNull()
  })
})
