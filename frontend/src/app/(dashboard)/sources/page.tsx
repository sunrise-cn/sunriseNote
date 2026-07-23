'use client'

import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { sourcesApi } from '@/lib/api/sources'
import { SourceListResponse } from '@/lib/types/api'
import { LoadingSpinner } from '@/components/common/LoadingSpinner'
import { EmptyState } from '@/components/common/EmptyState'
import { AppShell } from '@/components/layout/AppShell'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { SourceCard } from '@/components/sources/SourceCard'
import { AddSourceDialog } from '@/components/sources/AddSourceDialog'
import { FileText, Link as LinkIcon, Upload, AlignLeft, Plus, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useTranslation } from '@/lib/hooks/use-translation'
import { useRetrySource } from '@/lib/hooks/use-sources'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import { getApiErrorKey } from '@/lib/utils/error-handler'

type SourceTypeFilter = 'all' | 'link' | 'file' | 'text'

function getSourceTypeKey(source: SourceListResponse): Exclude<SourceTypeFilter, 'all'> {
  if (source.asset?.url) return 'link'
  if (source.asset?.file_path) return 'file'
  return 'text'
}

export default function SourcesPage() {
  const { t } = useTranslation()
  const [sources, setSources] = useState<SourceListResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [sortBy, setSortBy] = useState<'created' | 'updated'>('updated')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [searchTerm, setSearchTerm] = useState('')
  const [typeFilter, setTypeFilter] = useState<SourceTypeFilter>('all')
  const [addDialogOpen, setAddDialogOpen] = useState(false)
  const [deleteDialog, setDeleteDialog] = useState<{ open: boolean; source: SourceListResponse | null }>({
    open: false,
    source: null
  })
  const router = useRouter()
  const retrySource = useRetrySource()
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const sourcesRef = useRef<SourceListResponse[]>([])
  sourcesRef.current = sources
  const offsetRef = useRef(0)
  const loadingMoreRef = useRef(false)
  const hasMoreRef = useRef(true)
  const PAGE_SIZE = 30

  const fetchSources = useCallback(async (reset = false) => {
    try {
      // Check flags before proceeding
      if (!reset && (loadingMoreRef.current || !hasMoreRef.current)) {
        return
      }

      if (reset) {
        setLoading(true)
        offsetRef.current = 0
        setSources([])
        hasMoreRef.current = true
      } else {
        loadingMoreRef.current = true
        setLoadingMore(true)
      }

      const data = await sourcesApi.list({
        limit: PAGE_SIZE,
        offset: offsetRef.current,
        sort_by: sortBy,
        sort_order: sortOrder,
      })

      if (reset) {
        setSources(data)
      } else {
        setSources(prev => [...prev, ...data])
      }

      // Check if we have more data
      const hasMoreData = data.length === PAGE_SIZE
      hasMoreRef.current = hasMoreData
      offsetRef.current += data.length
    } catch (err) {
      console.error('Failed to fetch sources:', err)
      setError(t('sources.failedToLoad'))
      toast.error(t('sources.failedToLoad'))
    } finally {
      setLoading(false)
      setLoadingMore(false)
      loadingMoreRef.current = false
    }
  }, [sortBy, sortOrder, t('sources.failedToLoad')])

  // Initial load and when sort changes
  useEffect(() => {
    fetchSources(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortBy, sortOrder])

  // Client-side filtering over the loaded pages (title search + type chips)
  const normalizedQuery = searchTerm.trim().toLowerCase()
  const filteredSources = useMemo(() => {
    return sources.filter((source) => {
      if (typeFilter !== 'all' && getSourceTypeKey(source) !== typeFilter) {
        return false
      }
      if (!normalizedQuery) {
        return true
      }
      const title = (source.title || '').toLowerCase()
      const url = (source.asset?.url || '').toLowerCase()
      return title.includes(normalizedQuery) || url.includes(normalizedQuery)
    })
  }, [sources, typeFilter, normalizedQuery])

  const typeCounts = useMemo(() => {
    const counts: Record<SourceTypeFilter, number> = { all: sources.length, link: 0, file: 0, text: 0 }
    for (const source of sources) {
      counts[getSourceTypeKey(source)] += 1
    }
    return counts
  }, [sources])

  // Keyboard navigation across the card grid (linear move; Enter opens)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (filteredSources.length === 0) return
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return

      const scrollToSelectedCard = (index: number) => {
        setTimeout(() => {
          const container = scrollContainerRef.current
          if (!container) return
          const cards = container.querySelectorAll('[data-source-card]')
          const card = cards[index] as HTMLElement | undefined
          card?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
        }, 0)
      }

      switch (e.key) {
        case 'ArrowDown':
        case 'ArrowRight':
          e.preventDefault()
          setSelectedIndex((prev) => {
            const newIndex = Math.min(prev + 1, filteredSources.length - 1)
            scrollToSelectedCard(newIndex)
            return newIndex
          })
          break
        case 'ArrowUp':
        case 'ArrowLeft':
          e.preventDefault()
          setSelectedIndex((prev) => {
            const newIndex = Math.max(prev - 1, 0)
            scrollToSelectedCard(newIndex)
            return newIndex
          })
          break
        case 'Enter':
          e.preventDefault()
          if (filteredSources[selectedIndex]) {
            router.push(`/sources/${filteredSources[selectedIndex].id}`)
          }
          break
        case 'Home':
          e.preventDefault()
          setSelectedIndex(0)
          scrollToSelectedCard(0)
          break
        case 'End':
          e.preventDefault()
          setSelectedIndex(filteredSources.length - 1)
          scrollToSelectedCard(filteredSources.length - 1)
          break
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [filteredSources, selectedIndex, router])

  // Set up scroll listener after sources are loaded
  useEffect(() => {
    const scrollContainer = scrollContainerRef.current
    if (!scrollContainer) return

    let scrollTimeout: NodeJS.Timeout | null = null

    const handleScroll = () => {
      if (scrollTimeout) {
        clearTimeout(scrollTimeout)
      }

      scrollTimeout = setTimeout(() => {
        if (!scrollContainerRef.current) return

        const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current
        const distanceFromBottom = scrollHeight - scrollTop - clientHeight

        // Load more when within 200px of the bottom
        if (distanceFromBottom < 200 && !loadingMoreRef.current && hasMoreRef.current) {
          fetchSources(false)
        }
      }, 100)
    }

    scrollContainer.addEventListener('scroll', handleScroll)
    handleScroll() // Check on mount

    return () => {
      scrollContainer.removeEventListener('scroll', handleScroll)
      if (scrollTimeout) {
        clearTimeout(scrollTimeout)
      }
    }
  }, [fetchSources, sources.length])

  const handleSortChange = (value: string) => {
    const [field, order] = value.split(':') as ['created' | 'updated', 'asc' | 'desc']
    setSortBy(field)
    setSortOrder(order)
  }

  const handleCardClick = useCallback((index: number, sourceId: string) => {
    setSelectedIndex(index)
    router.push(`/sources/${sourceId}`)
  }, [router])

  const handleDeleteRequest = useCallback((sourceId: string) => {
    const source = sourcesRef.current.find(s => s.id === sourceId) ?? null
    setDeleteDialog({ open: true, source })
  }, [])

  const handleRetry = useCallback(async (sourceId: string) => {
    try {
      await retrySource.mutateAsync(sourceId)
    } catch (error) {
      console.error('Failed to retry source:', error)
    }
  }, [retrySource])

  const handleDeleteConfirm = async () => {
    if (!deleteDialog.source) return

    try {
      await sourcesApi.delete(deleteDialog.source.id)
      toast.success(t('sources.deleteSuccess'))
      // Remove the deleted source from the list
      setSources(prev => prev.filter(s => s.id !== deleteDialog.source?.id))
      setDeleteDialog({ open: false, source: null })
    } catch (err: unknown) {
      const error = err as { response?: { data?: { detail?: string } }, message?: string };
      console.error('Failed to delete source:', error)
      toast.error(t(getApiErrorKey(error.response?.data?.detail || error.message)))
    }
  }

  const typeChips: { value: SourceTypeFilter; label: string; icon?: React.ReactNode }[] = [
    { value: 'all', label: t('sources.filterAll', '全部') },
    { value: 'link', label: t('sources.type.link'), icon: <LinkIcon className="h-3.5 w-3.5" /> },
    { value: 'file', label: t('sources.type.file'), icon: <Upload className="h-3.5 w-3.5" /> },
    { value: 'text', label: t('sources.type.text'), icon: <AlignLeft className="h-3.5 w-3.5" /> },
  ]

  if (loading) {
    return (
      <AppShell>
        <div className="flex h-full items-center justify-center">
          <LoadingSpinner />
        </div>
      </AppShell>
    )
  }

  if (error) {
    return (
      <AppShell>
        <div className="flex h-full items-center justify-center">
          <p className="text-destructive">{error}</p>
        </div>
      </AppShell>
    )
  }

  if (sources.length === 0) {
    return (
      <AppShell>
        <div className="flex-1 overflow-y-auto p-6">
          <div className="mb-6 flex items-center gap-3">
            <h1 className="text-2xl font-semibold">{t('sources.allSources')}</h1>
            <Button className="ml-auto" onClick={() => setAddDialogOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              {t('sources.add')}
            </Button>
          </div>
          <EmptyState
            icon={FileText}
            title={t('sources.noSourcesYet')}
            description={t('sources.allSourcesDescShort')}
          />
        </div>
        <AddSourceDialog open={addDialogOpen} onOpenChange={setAddDialogOpen} />
      </AppShell>
    )
  }

  return (
    <AppShell>
      <div className="flex h-full flex-col px-6 pt-6">
        {/* Page header */}
        <div className="mb-4 flex flex-shrink-0 flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{t('sources.allSources')}</h1>
          <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
            {sources.length}
          </span>
          <Button className="ml-auto" onClick={() => setAddDialogOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            {t('sources.add')}
          </Button>
        </div>

        {/* Filters row */}
        <div className="mb-4 flex flex-shrink-0 flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t('sources.searchPlaceholder')}
              autoComplete="off"
              aria-label={t('sources.searchPlaceholder')}
              className="pl-9"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {typeChips.map((chip) => (
              <button
                key={chip.value}
                type="button"
                onClick={() => { setTypeFilter(chip.value); setSelectedIndex(0) }}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border bg-card px-3.5 py-1.5 text-xs text-muted-foreground transition-colors',
                  typeFilter === chip.value
                    ? 'border-primary/20 bg-primary/5 font-medium text-primary'
                    : 'hover:bg-muted'
                )}
              >
                {chip.icon}
                {chip.label}
                <span className="text-[11px] opacity-70">{typeCounts[chip.value]}</span>
              </button>
            ))}
          </div>
          <Select value={`${sortBy}:${sortOrder}`} onValueChange={handleSortChange}>
            <SelectTrigger className="ml-auto w-[150px]" aria-label={t('common.actions')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="updated:desc">{t('common.updated_label')} ↓</SelectItem>
              <SelectItem value="updated:asc">{t('common.updated_label')} ↑</SelectItem>
              <SelectItem value="created:desc">{t('common.created_label')} ↓</SelectItem>
              <SelectItem value="created:asc">{t('common.created_label')} ↑</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Card grid */}
        <div ref={scrollContainerRef} className="flex-1 overflow-y-auto pb-6">
          {filteredSources.length === 0 ? (
            <EmptyState
              icon={FileText}
              title={t('common.noMatches')}
              description={t('common.tryDifferentSearch')}
            />
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(270px,1fr))] gap-3.5">
              {filteredSources.map((source, index) => (
                <div
                  key={source.id}
                  data-source-card
                  onMouseEnter={() => setSelectedIndex(index)}
                  className={cn(
                    'rounded-xl',
                    selectedIndex === index && 'ring-2 ring-primary/40'
                  )}
                >
                  <SourceCard
                    source={source}
                    className="h-full"
                    onClick={(sourceId) => handleCardClick(index, sourceId)}
                    onDelete={handleDeleteRequest}
                    onRetry={handleRetry}
                    onRefresh={() => fetchSources(true)}
                  />
                </div>
              ))}
            </div>
          )}
          {loadingMore && (
            <div className="flex items-center justify-center py-6">
              <LoadingSpinner />
              <span className="ml-2 text-muted-foreground">{t('sources.loadingMore')}</span>
            </div>
          )}
        </div>
      </div>

      <AddSourceDialog open={addDialogOpen} onOpenChange={setAddDialogOpen} />

      <ConfirmDialog
        open={deleteDialog.open}
        onOpenChange={(open) => setDeleteDialog({ open, source: deleteDialog.source })}
        title={t('sources.delete')}
        description={t('sources.deleteConfirmWithTitle').replace('{title}', deleteDialog.source?.title || t('sources.untitledSource'))}
        confirmText={t('common.delete')}
        confirmVariant="destructive"
        onConfirm={handleDeleteConfirm}
      />
    </AppShell>
  )
}
