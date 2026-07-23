import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import i18n from '@/lib/i18n'

const DEFAULT_RETURN_PATH = '/sources'
const DEFAULT_RETURN_LABEL_KEY = 'navigation.backToSources'
const STALE_AFTER_MS = 3600000 // 1 hour

interface ReturnToContext {
  path: string
  /**
   * i18n key for the back-link label — never the literal text, so a label
   * persisted in sessionStorage follows the active locale on restore.
   */
  labelKey?: string
  preserveState?: {
    scrollPosition?: number
    highlightItemId?: string
    timestamp?: number
  }
}

interface NavigationState {
  returnTo?: ReturnToContext
  setReturnTo: (path: string, labelKey?: string, preserveState?: object) => void
  clearReturnTo: () => void
  getReturnPath: () => string
  getReturnLabel: () => string
}

function isStale(returnTo: ReturnToContext | undefined): boolean {
  const timestamp = returnTo?.preserveState?.timestamp
  return Boolean(timestamp && Date.now() - timestamp > STALE_AFTER_MS)
}

export const useNavigationStore = create<NavigationState>()(
  persist(
    (set, get) => ({
      returnTo: undefined,

      setReturnTo: (path, labelKey, preserveState) => set({
        returnTo: {
          path,
          labelKey,
          preserveState: {
            ...preserveState,
            timestamp: Date.now()
          }
        }
      }),

      clearReturnTo: () => set({ returnTo: undefined }),

      getReturnPath: () => {
        const state = get()
        const returnTo = state.returnTo

        // Check if context is stale (older than 1 hour)
        if (isStale(returnTo)) {
          set({ returnTo: undefined })
          return DEFAULT_RETURN_PATH
        }

        return returnTo?.path || DEFAULT_RETURN_PATH
      },

      getReturnLabel: () => {
        const state = get()
        const returnTo = state.returnTo

        // Check if context is stale (older than 1 hour)
        if (isStale(returnTo)) {
          set({ returnTo: undefined })
          return i18n.t(DEFAULT_RETURN_LABEL_KEY, '返回来源')
        }

        return i18n.t(returnTo?.labelKey || DEFAULT_RETURN_LABEL_KEY, '返回来源')
      }
    }),
    {
      name: 'navigation-storage',
      version: 1,
      migrate: (persistedState, version) => {
        // v0 stored a literal English `label`; drop that context rather than
        // carrying a frozen-language string forward.
        if (version < 1 && persistedState && typeof persistedState === 'object') {
          return { ...(persistedState as NavigationState), returnTo: undefined }
        }
        return persistedState as NavigationState
      },
      storage: {
        getItem: (name: string) => {
          try {
            const value = sessionStorage.getItem(name)
            return value
          } catch {
            return null
          }
        },
        setItem: (name: string, value: string) => {
          try {
            sessionStorage.setItem(name, value)
          } catch {
            // Silently fail if sessionStorage is not available
          }
        },
        removeItem: (name: string) => {
          try {
            sessionStorage.removeItem(name)
          } catch {
            // Silently fail if sessionStorage is not available
          }
        }
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any
    }
  )
)
