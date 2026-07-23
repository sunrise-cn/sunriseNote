import { create } from 'zustand'

export interface NotebookContextStats {
  tokenCount: number
  charCount: number
}

interface NotebookContextState {
  /** Context-size stats keyed by notebook id (from the latest buildContext call). */
  stats: Record<string, NotebookContextStats>
  setStats: (notebookId: string, stats: NotebookContextStats) => void
}

/**
 * Shared per-notebook context-size stats. Written by the chat column after
 * buildContext resolves, read by the sources column ContextMeter and the chat
 * header context pill. Not persisted — recomputed live while the page is open.
 */
export const useNotebookContextStore = create<NotebookContextState>()((set) => ({
  stats: {},
  setStats: (notebookId, stats) =>
    set((state) => ({ stats: { ...state.stats, [notebookId]: stats } })),
}))
