'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useNotebooks } from '@/lib/hooks/use-notebooks'
import { useRecentNotebooksStore } from '@/lib/stores/recent-notebooks-store'

/**
 * Smart landing gate (review E-9): jump straight into the most recent valid
 * notebook workbench; fall back to the notebooks grid when there is none.
 * Renders a skeleton while deciding to avoid a flash of the wrong page.
 */
export default function DashboardPage() {
  const router = useRouter()
  const recentIds = useRecentNotebooksStore((state) => state.recentIds)
  const { data: notebooks, isLoading } = useNotebooks(false)

  useEffect(() => {
    if (isLoading) return
    // First recent id that still resolves to an existing notebook wins
    const targetId = recentIds.find((id) => notebooks?.some((notebook) => notebook.id === id))
    if (targetId) {
      router.replace(`/notebooks/${encodeURIComponent(targetId)}`)
    } else {
      router.replace('/notebooks')
    }
  }, [isLoading, notebooks, recentIds, router])

  return <LandingSkeleton />
}

function LandingSkeleton() {
  return (
    <div className="flex h-screen flex-col overflow-hidden" aria-busy="true">
      <div className="flex h-14 shrink-0 items-center gap-3 border-b bg-background px-4">
        <div className="h-7 w-7 animate-pulse rounded-lg bg-muted" />
        <div className="h-4 w-28 animate-pulse rounded bg-muted" />
        <div className="mx-auto h-9 w-full max-w-[480px] animate-pulse rounded-full bg-muted" />
        <div className="h-9 w-9 animate-pulse rounded-full bg-muted" />
      </div>
      <div className="flex h-12 shrink-0 items-center gap-2 border-b bg-background px-4">
        <div className="h-9 w-32 animate-pulse rounded-full bg-muted" />
        <div className="h-9 w-36 animate-pulse rounded-full bg-muted" />
        <div className="h-9 w-28 animate-pulse rounded-full bg-muted" />
      </div>
      <div className="flex flex-1 min-h-0 gap-6 p-6">
        <div className="hidden w-80 shrink-0 animate-pulse rounded-xl bg-muted lg:block" />
        <div className="flex-1 animate-pulse rounded-xl bg-muted" />
        <div className="hidden w-[360px] shrink-0 animate-pulse rounded-xl bg-muted lg:block" />
      </div>
    </div>
  )
}
