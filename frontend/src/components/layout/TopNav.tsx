'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuth } from '@/lib/hooks/use-auth'
import { useNotebooks, useUpdateNotebook } from '@/lib/hooks/use-notebooks'
import { useTheme, type Theme } from '@/lib/stores/theme-store'
import { useTranslation } from '@/lib/hooks/use-translation'
import { useCommandPalette } from '@/components/common/CommandPalette'
import { useRecentNotebooksStore } from '@/lib/stores/recent-notebooks-store'
import { NotebookDeleteDialog } from '@/app/(dashboard)/notebooks/components/NotebookDeleteDialog'
import {
  Archive,
  ArchiveRestore,
  Bot,
  ChevronDown,
  ChevronRight,
  FileText,
  Languages,
  LogOut,
  Mic,
  Monitor,
  Moon,
  Pencil,
  Search,
  Settings,
  Shuffle,
  Sun,
  Trash2,
  User,
  Wrench,
} from 'lucide-react'
import type { TFunction } from 'i18next'

const getAccountNavItems = (t: TFunction) => [
  { name: t('navigation.sources'), href: '/sources', icon: FileText },
  { name: t('navigation.askAndSearch'), href: '/search', icon: Search },
  { name: t('navigation.podcasts'), href: '/podcasts', icon: Mic },
  { name: t('navigation.models'), href: '/settings/api-keys', icon: Bot },
  { name: t('navigation.transformations'), href: '/transformations', icon: Shuffle },
  { name: t('navigation.settings'), href: '/settings', icon: Settings },
  { name: t('navigation.advanced'), href: '/advanced', icon: Wrench },
]

const getThemeOptions = (t: TFunction) => [
  { name: t('common.light'), value: 'light' as Theme, icon: Sun },
  { name: t('common.dark'), value: 'dark' as Theme, icon: Moon },
  { name: t('common.system'), value: 'system' as Theme, icon: Monitor },
]

// Mirrors the language list in LanguageToggle (same codes, same label keys)
const LANGUAGES: { code: string; labelKey: string; prefixes: string[] }[] = [
  { code: 'en-US', labelKey: 'common.english', prefixes: ['en'] },
  { code: 'ca-ES', labelKey: 'common.catalan', prefixes: ['ca'] },
  { code: 'zh-CN', labelKey: 'common.chinese', prefixes: ['zh-Hans', 'zh'] },
  { code: 'zh-TW', labelKey: 'common.traditionalChinese', prefixes: ['zh-Hant'] },
  { code: 'pt-BR', labelKey: 'common.portuguese', prefixes: ['pt'] },
  { code: 'ja-JP', labelKey: 'common.japanese', prefixes: ['ja'] },
  { code: 'fr-FR', labelKey: 'common.french', prefixes: ['fr'] },
  { code: 'ru-RU', labelKey: 'common.russian', prefixes: ['ru'] },
  { code: 'bn-IN', labelKey: 'common.bengali', prefixes: ['bn'] },
  { code: 'es-ES', labelKey: 'common.spanish', prefixes: ['es'] },
  { code: 'de-DE', labelKey: 'common.german', prefixes: ['de'] },
  { code: 'pl-PL', labelKey: 'common.polish', prefixes: ['pl'] },
  { code: 'tr-TR', labelKey: 'common.turkish', prefixes: ['tr'] },
]

function getModuleName(pathname: string | null, t: TFunction): string | null {
  if (!pathname) return null
  if (pathname.startsWith('/sources')) return t('navigation.sources')
  if (pathname.startsWith('/search')) return t('navigation.askAndSearch')
  if (pathname.startsWith('/podcasts')) return t('navigation.podcasts')
  if (pathname.startsWith('/settings/api-keys')) return t('navigation.models')
  if (pathname.startsWith('/settings')) return t('navigation.settings')
  if (pathname.startsWith('/transformations')) return t('navigation.transformations')
  if (pathname.startsWith('/advanced')) return t('navigation.advanced')
  return null
}

export function TopNav() {
  const { t, language, setLanguage } = useTranslation()
  const pathname = usePathname()
  const router = useRouter()
  const { logout } = useAuth()
  const { theme, setTheme } = useTheme()
  const { data: notebooks } = useNotebooks(false)
  const updateNotebook = useUpdateNotebook()
  const removeRecent = useRecentNotebooksStore((state) => state.removeRecent)
  const togglePalette = useCommandPalette((state) => state.toggle)
  const openPalette = useCommandPalette((state) => state.setOpen)

  const [renameOpen, setRenameOpen] = useState(false)
  const [renameValue, setRenameValue] = useState('')
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [isMac, setIsMac] = useState(true) // Default to Mac for SSR

  // Detect platform for keyboard shortcut display
  useEffect(() => {
    setIsMac(navigator.platform.toLowerCase().includes('mac'))
  }, [])

  // Global keyboard listener for ⌘K / Ctrl+K (migrated from the old sidebar-era palette)
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      // Skip if focus is inside editable elements
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.isContentEditable ||
          ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      ) {
        return
      }

      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        e.stopPropagation()
        togglePalette()
      }
    }

    // Use capture phase to intercept before other handlers
    document.addEventListener('keydown', down, true)
    return () => document.removeEventListener('keydown', down, true)
  }, [togglePalette])

  const accountNavItems = useMemo(() => getAccountNavItems(t), [t])
  const themeOptions = useMemo(() => getThemeOptions(t), [t])

  const notebookMatch = pathname?.match(/^\/notebooks\/([^/]+)/)
  const currentNotebookId = notebookMatch ? decodeURIComponent(notebookMatch[1]) : null
  const currentNotebook = useMemo(
    () => notebooks?.find((notebook) => notebook.id === currentNotebookId) ?? null,
    [notebooks, currentNotebookId]
  )
  const isNotebooksIndex = pathname === '/notebooks'
  const moduleName = useMemo(() => getModuleName(pathname, t), [pathname, t])

  const currentLanguageCode = useMemo(() => {
    const lang = language || 'en-US'
    const match = LANGUAGES.find(
      (entry) => entry.code === lang || entry.prefixes.some((prefix) => lang.startsWith(prefix))
    )
    return match?.code ?? lang
  }, [language])

  const handleArchiveToggle = () => {
    if (!currentNotebook) return
    const archiving = !currentNotebook.archived
    updateNotebook.mutate({
      id: currentNotebook.id,
      data: { archived: archiving },
    })
    // An archived notebook must no longer be a smart-landing / tabs candidate
    if (archiving) {
      removeRecent(currentNotebook.id)
    }
  }

  const openRenameDialog = () => {
    if (!currentNotebook) return
    setRenameValue(currentNotebook.name)
    setRenameOpen(true)
  }

  const handleRenameSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    const name = renameValue.trim()
    if (currentNotebook && name && name !== currentNotebook.name) {
      await updateNotebook.mutateAsync({ id: currentNotebook.id, data: { name } })
    }
    setRenameOpen(false)
  }

  const searchPlaceholder = t('topNav.searchPlaceholder', '搜索笔记、来源、播客…')

  const breadcrumb = currentNotebookId ? (
    <nav
      aria-label={t('navigation.notebooks')}
      className="flex min-w-0 items-center gap-1.5 text-sm"
    >
      <Link
        href="/notebooks"
        className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
      >
        {t('navigation.notebooks')}
      </Link>
      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      <DropdownMenu>
        <DropdownMenuTrigger
          className="flex max-w-[240px] items-center gap-1 rounded-md px-1 py-0.5 font-medium outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          data-testid="notebook-switcher"
        >
          <span className="truncate">{currentNotebook?.name ?? '…'}</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          {notebooks?.map((notebook) => (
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
          <DropdownMenuItem onSelect={openRenameDialog} disabled={!currentNotebook} className="gap-2">
            <Pencil className="h-4 w-4" />
            {t('topNav.rename', '重命名')}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={handleArchiveToggle}
            disabled={!currentNotebook}
            className="gap-2"
          >
            {currentNotebook?.archived ? (
              <>
                <ArchiveRestore className="h-4 w-4" />
                {t('notebooks.unarchive')}
              </>
            ) : (
              <>
                <Archive className="h-4 w-4" />
                {t('notebooks.archive')}
              </>
            )}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => setDeleteOpen(true)}
            disabled={!currentNotebook}
            className="gap-2 text-destructive focus:text-destructive"
          >
            <Trash2 className="h-4 w-4" />
            {t('common.delete')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  ) : (
    <span className="truncate text-sm font-medium">
      {isNotebooksIndex ? t('navigation.notebooks') : moduleName}
    </span>
  )

  return (
    <>
      <header className="sticky top-0 z-20 grid h-14 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-4 border-b bg-background px-4">
        {/* Left: logo + breadcrumb */}
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/notebooks" className="flex shrink-0 items-center gap-2">
            <Image src="/logo.svg" alt={t('common.appName')} width={28} height={28} />
            <span className="hidden text-[15px] font-semibold sm:inline">
              {t('common.appName')}
            </span>
          </Link>
          {/* 窄屏隐藏面包屑（下方笔记本 tabs 已显示当前笔记本），避免与搜索/头像拥挤 */}
          <div className="hidden min-w-0 sm:block">{breadcrumb}</div>
        </div>

        {/* Center: read-only global search trigger */}
        <button
          type="button"
          onClick={() => openPalette(true)}
          data-testid="topnav-search"
          aria-label={searchPlaceholder}
          className="hidden h-9 w-full items-center gap-2 rounded-full bg-muted px-4 text-sm text-muted-foreground transition-colors hover:bg-muted/80 md:flex md:w-[360px] xl:w-[480px]"
        >
          <Search className="h-4 w-4 shrink-0" />
          <span className="flex-1 truncate text-left">{searchPlaceholder}</span>
          <kbd className="pointer-events-none inline-flex h-5 select-none items-center gap-1 rounded border bg-card px-1.5 font-mono text-[10px] font-medium text-muted-foreground">
            {isMac ? <span className="text-xs">⌘</span> : <span>Ctrl+</span>}K
          </kbd>
        </button>

        {/* Right: mobile search icon + avatar menu */}
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => openPalette(true)}
            aria-label={searchPlaceholder}
          >
            <Search className="h-4 w-4" />
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="rounded-full"
                data-testid="topnav-avatar"
                aria-label={t('common.appName')}
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <User className="h-4 w-4" />
                </span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>{t('common.appName')}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {accountNavItems.map((item) => (
                <DropdownMenuItem
                  key={item.href}
                  onSelect={() => router.push(item.href)}
                  className="gap-2"
                >
                  <item.icon className="h-4 w-4" />
                  {item.name}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="gap-2">
                  <Sun className="h-4 w-4" />
                  {t('common.theme')}
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuRadioGroup
                    value={theme}
                    onValueChange={(value) => setTheme(value as Theme)}
                  >
                    {themeOptions.map((option) => (
                      <DropdownMenuRadioItem
                        key={option.value}
                        value={option.value}
                        className="gap-2"
                      >
                        <option.icon className="h-4 w-4" />
                        {option.name}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="gap-2">
                  <Languages className="h-4 w-4" />
                  {t('common.language')}
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuRadioGroup
                    value={currentLanguageCode}
                    onValueChange={(code) => setLanguage(code)}
                  >
                    {LANGUAGES.map((entry) => (
                      <DropdownMenuRadioItem key={entry.code} value={entry.code}>
                        {t(entry.labelKey)}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={logout} className="gap-2">
                <LogOut className="h-4 w-4" />
                {t('common.signOut')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Rename current notebook */}
      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>{t('topNav.renameNotebookTitle', '重命名笔记本')}</DialogTitle>
            <DialogDescription>{currentNotebook?.name}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRenameSubmit} className="space-y-4">
            <Input
              id="notebook-rename"
              name="notebook-rename"
              value={renameValue}
              onChange={(event) => setRenameValue(event.target.value)}
              placeholder={t('notebooks.namePlaceholder')}
              autoComplete="off"
              autoFocus
            />
            <DialogFooter className="gap-2 sm:gap-0">
              <Button type="button" variant="outline" onClick={() => setRenameOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={!renameValue.trim() || updateNotebook.isPending}>
                {t('common.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete current notebook (existing dialog, redirects to /notebooks afterwards) */}
      {currentNotebook && (
        <NotebookDeleteDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          notebookId={currentNotebook.id}
          notebookName={currentNotebook.name}
          redirectAfterDelete
        />
      )}
    </>
  )
}
