'use client'

import { TopNav } from './TopNav'
import { NotebookTabsBar } from './NotebookTabsBar'
import { SetupBanner } from './SetupBanner'

interface AppShellProps {
  children: React.ReactNode
}

export function AppShell({ children }: AppShellProps) {
  return (
    <div className="flex h-screen flex-col overflow-hidden">
      <TopNav />
      <NotebookTabsBar />
      <SetupBanner />
      <main className="flex flex-1 min-h-0 flex-col overflow-hidden">{children}</main>
    </div>
  )
}
