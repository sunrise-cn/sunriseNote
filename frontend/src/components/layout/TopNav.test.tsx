/* eslint-disable @typescript-eslint/no-explicit-any */
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { TopNav } from './TopNav'
import { useCommandPalette } from '@/components/common/CommandPalette'
import { useNotebooks } from '@/lib/hooks/use-notebooks'

// Control the pathname per test (setup.ts mocks next/navigation with a fixed '')
const { mockUsePathname } = vi.hoisted(() => ({
  mockUsePathname: vi.fn(() => '/'),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => mockUsePathname(),
  useSearchParams: () => new URLSearchParams(),
}))

vi.mock('@/lib/hooks/use-notebooks', () => ({
  useNotebooks: vi.fn(() => ({ data: undefined, isLoading: false })),
  useUpdateNotebook: vi.fn(() => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false })),
  useNotebookDeletePreview: vi.fn(() => ({ data: undefined, isLoading: false })),
  useDeleteNotebook: vi.fn(() => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false })),
}))

const sampleNotebooks = [
  {
    id: 'nb1',
    name: 'AI 研究',
    description: '',
    archived: false,
    created: '2026-01-01',
    updated: '2026-01-02',
    source_count: 5,
    note_count: 2,
  },
  {
    id: 'nb2',
    name: '产品心理学',
    description: '',
    archived: false,
    created: '2026-01-01',
    updated: '2026-01-02',
    source_count: 8,
    note_count: 4,
  },
]

describe('TopNav', () => {
  beforeEach(() => {
    useCommandPalette.setState({ open: false })
    mockUsePathname.mockReturnValue('/')
    vi.mocked(useNotebooks).mockReturnValue({
      data: sampleNotebooks,
      isLoading: false,
    } as any)
  })

  it('renders logo, app name and the search trigger', () => {
    render(<TopNav />)

    expect(screen.getByText('common.appName')).toBeDefined()
    expect(screen.getByTestId('topnav-search')).toBeDefined()
    expect(screen.getByTestId('topnav-avatar')).toBeDefined()
  })

  it('opens the command palette when clicking the search trigger', () => {
    render(<TopNav />)

    fireEvent.click(screen.getByTestId('topnav-search'))

    expect(useCommandPalette.getState().open).toBe(true)
  })

  it('toggles the command palette on ⌘K / Ctrl+K', () => {
    render(<TopNav />)

    fireEvent.keyDown(document, { key: 'k', metaKey: true })
    expect(useCommandPalette.getState().open).toBe(true)

    fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
    expect(useCommandPalette.getState().open).toBe(false)
  })

  it('shows the module name as breadcrumb on non-notebook routes', () => {
    mockUsePathname.mockReturnValue('/settings')

    render(<TopNav />)

    expect(screen.getByText('navigation.settings')).toBeDefined()
  })

  it('shows the current notebook switcher on a notebook workbench route', () => {
    mockUsePathname.mockReturnValue('/notebooks/nb1')

    render(<TopNav />)

    expect(screen.getByTestId('notebook-switcher')).toBeDefined()
    expect(screen.getByText('AI 研究')).toBeDefined()
    // Parent crumb links back to the notebooks grid
    expect(screen.getByText('navigation.notebooks').closest('a')?.getAttribute('href')).toBe(
      '/notebooks'
    )
  })
})
