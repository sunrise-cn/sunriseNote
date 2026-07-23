import { create } from 'zustand'
import { persist } from 'zustand/middleware'

const MAX_RECENT_NOTEBOOKS = 8

interface RecentNotebooksState {
  /** Most-recently-visited notebook ids, most recent first. Single source of truth for smart landing. */
  recentIds: string[]
  /** Push an id to the front (deduped, capped at MAX_RECENT_NOTEBOOKS). */
  pushRecent: (id: string) => void
  /** Remove a single id (e.g. after archiving the current notebook). */
  removeRecent: (id: string) => void
  /** Drop ids that no longer resolve to an existing notebook (self-healing after delete/archive). */
  pruneRecents: (existingIds: string[]) => void
}

export const useRecentNotebooksStore = create<RecentNotebooksState>()(
  persist(
    (set) => ({
      recentIds: [],

      pushRecent: (id) =>
        set((state) => ({
          recentIds: [id, ...state.recentIds.filter((recentId) => recentId !== id)].slice(
            0,
            MAX_RECENT_NOTEBOOKS
          ),
        })),

      removeRecent: (id) =>
        set((state) => ({
          recentIds: state.recentIds.filter((recentId) => recentId !== id),
        })),

      pruneRecents: (existingIds) =>
        set((state) => {
          const pruned = state.recentIds.filter((id) => existingIds.includes(id))
          // Avoid pointless persist writes when nothing changed
          return pruned.length === state.recentIds.length ? state : { recentIds: pruned }
        }),
    }),
    {
      name: 'recent-notebooks-storage',
    }
  )
)
