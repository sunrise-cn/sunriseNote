import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type MobileNotebookTab = 'sources' | 'chat' | 'studio'

interface NotebookColumnsState {
  sourcesCollapsed: boolean
  studioCollapsed: boolean
  mobileActiveTab: MobileNotebookTab
  toggleSources: () => void
  toggleStudio: () => void
  setSources: (collapsed: boolean) => void
  setStudio: (collapsed: boolean) => void
  setMobileActiveTab: (tab: MobileNotebookTab) => void
}

interface PersistedColumnsState {
  sourcesCollapsed: boolean
  studioCollapsed: boolean
}

export const useNotebookColumnsStore = create<NotebookColumnsState>()(
  persist(
    (set) => ({
      sourcesCollapsed: false,
      studioCollapsed: false,
      mobileActiveTab: 'chat',
      toggleSources: () => set((state) => ({ sourcesCollapsed: !state.sourcesCollapsed })),
      toggleStudio: () => set((state) => ({ studioCollapsed: !state.studioCollapsed })),
      setSources: (collapsed) => set({ sourcesCollapsed: collapsed }),
      setStudio: (collapsed) => set({ studioCollapsed: collapsed }),
      setMobileActiveTab: (tab) => set({ mobileActiveTab: tab }),
    }),
    {
      name: 'notebook-columns-storage',
      // v1 → v2: the retired `notesCollapsed` flag governed the old Notes
      // column; the right column is now Studio, so carry the value over to
      // `studioCollapsed` to avoid a layout jump for existing users.
      version: 2,
      // mobileActiveTab is intentionally NOT persisted: a refresh always
      // returns to the default chat tab (user decision — the mobile tab is
      // not remembered across reloads).
      partialize: (state): PersistedColumnsState => ({
        sourcesCollapsed: state.sourcesCollapsed,
        studioCollapsed: state.studioCollapsed,
      }),
      migrate: (persistedState, version) => {
        const state = persistedState as
          | (Partial<PersistedColumnsState> & { notesCollapsed?: boolean })
          | undefined
        if (version < 2) {
          return {
            sourcesCollapsed: state?.sourcesCollapsed ?? false,
            studioCollapsed: state?.studioCollapsed ?? state?.notesCollapsed ?? false,
          }
        }
        return {
          sourcesCollapsed: state?.sourcesCollapsed ?? false,
          studioCollapsed: state?.studioCollapsed ?? false,
        }
      },
    }
  )
)
