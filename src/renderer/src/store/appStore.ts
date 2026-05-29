import { create } from 'zustand'

export interface Comic {
  id: string
  title: string
  filePath: string
  fileType: string
  coverImage: string
  pageCount: number
  addedAt: string
  readingProgress: {
    currentPage: number
    lastReadAt: string
    isCompleted: boolean
  }
  readingConfig: {
    direction: 'ltr' | 'rtl'
    spreadOffset: number
  }
  metadata?: ComicMetadataInfo
  seriesKey?: string     // 시리즈 그룹핑 키
  volume?: number        // 권수 (레거시)
  episode?: number       // 화수
}

export interface ComicMetadataInfo {
  seriesTitle: string
  number?: number
  episodeType: 'volume' | 'episode'
  writer?: string          // 글 (스토리 작가)
  artist?: string          // 그림 (작화 작가)
  originator?: string      // 원작 (원작자)
  publishedAt?: string
  customCover?: string
  autoExtracted?: boolean
  updatedAt: string
}

export interface AppSettings {
  apiKey: string
  defaultDirection: 'ltr' | 'rtl'
  defaultViewMode: 'single' | 'double'
  defaultFitMode: 'height' | 'width' | 'screen' | 'original'
  backgroundColor: string
  overlayOpacity: number
  translationFontSize: number
  showOriginalText: boolean
  libraryGroupBy: 'none' | 'series' | 'author' | 'year'
}

interface AppState {
  // 라이브러리
  comics: Comic[]
  setComics: (comics: Comic[]) => void
  addComic: (comic: Comic) => void
  removeComic: (id: string) => void
  updateComicProgress: (id: string, page: number) => void

  // 현재 열린 만화
  currentComic: Comic | null
  setCurrentComic: (comic: Comic | null) => void

  // 설정
  settings: AppSettings
  setSettings: (settings: AppSettings) => void

  // 라이브러리 필터/정렬
  sortBy: 'recent' | 'added' | 'title' | 'progress'
  setSortBy: (sort: 'recent' | 'added' | 'title' | 'progress') => void
  filterBy: 'all' | 'reading' | 'completed' | 'unread'
  setFilterBy: (filter: 'all' | 'reading' | 'completed' | 'unread') => void
  searchQuery: string
  setSearchQuery: (q: string) => void
}

export const useAppStore = create<AppState>((set) => ({
  comics: [],
  setComics: (comics) => set({ comics }),
  addComic: (comic) => set((s) => ({ comics: [comic, ...s.comics.filter(c => c.id !== comic.id)] })),
  removeComic: (id) => set((s) => ({ comics: s.comics.filter(c => c.id !== id) })),
  updateComicProgress: (id, page) =>
    set((s) => ({
      comics: s.comics.map(c =>
        c.id === id
          ? { ...c, readingProgress: { ...c.readingProgress, currentPage: page, lastReadAt: new Date().toISOString() } }
          : c
      )
    })),

  currentComic: null,
  setCurrentComic: (comic) => set({ currentComic: comic }),

  settings: {
    apiKey: '',
    defaultDirection: 'rtl',
    defaultViewMode: 'single',
    defaultFitMode: 'height',
    backgroundColor: '#0f0f0f',
    overlayOpacity: 100,
    translationFontSize: 13,
    showOriginalText: false,
    libraryGroupBy: 'series',
  },
  setSettings: (settings) => set({ settings }),

  sortBy: 'recent',
  setSortBy: (sortBy) => set({ sortBy }),
  filterBy: 'all',
  setFilterBy: (filterBy) => set({ filterBy }),
  searchQuery: '',
  setSearchQuery: (searchQuery) => set({ searchQuery }),
}))
