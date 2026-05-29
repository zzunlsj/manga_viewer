import { create } from 'zustand'
import { PageTranslation } from '../types'

interface ViewerState {
  currentPage: number
  setCurrentPage: (page: number) => void
  pageCount: number
  setPageCount: (count: number) => void
  pages: string[]
  setPages: (pages: string[]) => void

  viewMode: 'single' | 'double'
  setViewMode: (mode: 'single' | 'double') => void
  direction: 'ltr' | 'rtl'
  setDirection: (dir: 'ltr' | 'rtl') => void
  spreadOffset: number
  setSpreadOffset: (offset: number) => void
  fitMode: 'height' | 'width' | 'screen' | 'original'
  setFitMode: (mode: 'height' | 'width' | 'screen' | 'original') => void

  // 번역 상태
  translationEnabled: boolean
  setTranslationEnabled: (enabled: boolean) => void
  showOriginal: boolean
  setShowOriginal: (show: boolean) => void
  peekOriginal: boolean           // Space 누르는 동안 원문 보기
  setPeekOriginal: (v: boolean) => void
  translationCache: Record<number, PageTranslation>
  setTranslationCache: (page: number, data: PageTranslation) => void
  clearTranslationCache: (page?: number) => void
  isTranslating: boolean
  setIsTranslating: (loading: boolean) => void
  translatingPages: Set<number>
  setTranslatingPage: (page: number, loading: boolean) => void

  settingsOpen: boolean
  setSettingsOpen: (open: boolean) => void

  pageLoading: Record<number, boolean>
  setPageLoading: (page: number, loading: boolean) => void

  reset: () => void
}

export const useViewerStore = create<ViewerState>((set) => ({
  currentPage: 0,
  setCurrentPage: (currentPage) => set({ currentPage }),
  pageCount: 0,
  setPageCount: (pageCount) => set({ pageCount }),
  pages: [],
  setPages: (pages) => set({ pages }),

  viewMode: 'single',
  setViewMode: (viewMode) => set({ viewMode }),
  direction: 'rtl',
  setDirection: (direction) => set({ direction }),
  spreadOffset: 0,
  setSpreadOffset: (spreadOffset) => set({ spreadOffset }),
  fitMode: 'height',
  setFitMode: (fitMode) => set({ fitMode }),

  translationEnabled: false,
  setTranslationEnabled: (translationEnabled) => set({ translationEnabled }),
  showOriginal: false,
  setShowOriginal: (showOriginal) => set({ showOriginal }),
  peekOriginal: false,
  setPeekOriginal: (peekOriginal) => set({ peekOriginal }),
  translationCache: {},
  setTranslationCache: (page, data) =>
    set((s) => ({ translationCache: { ...s.translationCache, [page]: data } })),
  clearTranslationCache: (page) =>
    set((s) => {
      if (page !== undefined) {
        const next = { ...s.translationCache }
        delete next[page]
        return { translationCache: next }
      }
      return { translationCache: {} }
    }),
  isTranslating: false,
  setIsTranslating: (isTranslating) => set({ isTranslating }),
  translatingPages: new Set(),
  setTranslatingPage: (page, loading) =>
    set((s) => {
      const next = new Set(s.translatingPages)
      loading ? next.add(page) : next.delete(page)
      return { translatingPages: next, isTranslating: next.size > 0 }
    }),

  settingsOpen: false,
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),

  pageLoading: {},
  setPageLoading: (page, loading) =>
    set((s) => ({ pageLoading: { ...s.pageLoading, [page]: loading } })),

  reset: () => set({
    currentPage: 0, pageCount: 0, pages: [],
    translationEnabled: false, showOriginal: false, peekOriginal: false,
    translationCache: {}, isTranslating: false, translatingPages: new Set(),
    settingsOpen: false, pageLoading: {}
  })
}))
