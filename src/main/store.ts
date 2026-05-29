import { app } from 'electron'
import * as fs from 'fs'
import * as path from 'path'

const DATA_DIR = path.join(app.getPath('userData'), 'manga-viewer')
const LIBRARY_FILE = path.join(DATA_DIR, 'library.json')
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json')
const COVERS_DIR = path.join(DATA_DIR, 'covers')
const TRANSLATIONS_DIR = path.join(DATA_DIR, 'translations')

// 디렉토리 초기화
function ensureDirs() {
  ;[DATA_DIR, COVERS_DIR, TRANSLATIONS_DIR].forEach(dir => {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
  })
}

export interface ReadingProgress {
  currentPage: number
  lastReadAt: string
  isCompleted: boolean
}

export interface ReadingConfig {
  direction: 'ltr' | 'rtl'
  spreadOffset: number
}

// 메타데이터 (수동 입력)
export interface ComicMetadataInfo {
  seriesTitle: string      // 시리즈 제목 (그룹핑 기준)
  volume?: number          // 권수
  author?: string          // 작가
  publishedAt?: string     // 발행 년월 (YYYY-MM)
  customCover?: string     // 사용자 지정 표지 base64 (없으면 첫 페이지 사용)
  updatedAt: string
}

export interface Comic {
  id: string
  title: string
  filePath: string
  fileType: string
  coverImage: string       // 로컬 표지 base64
  pageCount: number
  addedAt: string
  readingProgress: ReadingProgress
  readingConfig: ReadingConfig
  // 메타데이터 (선택)
  metadata?: ComicMetadataInfo
  // 시리즈 그룹핑
  seriesKey?: string       // 같은 시리즈끼리 묶는 키
  volume?: number
}

export interface Library {
  comics: Comic[]
  lastUpdated: string
}

export interface AppSettings {
  apiKey: string
  defaultDirection: 'ltr' | 'rtl'
  defaultViewMode: 'single' | 'double'
  defaultFitMode: 'height' | 'width' | 'screen' | 'original'
  backgroundColor: '#0f0f0f' | '#ffffff' | '#808080'
  translationLanguage: 'ko'
  overlayOpacity: number
  translationFontSize: number
  showOriginalText: boolean
  libraryGroupBy: 'none' | 'series' | 'author' | 'year'
}

const DEFAULT_SETTINGS: AppSettings = {
  apiKey: '',
  defaultDirection: 'rtl',
  defaultViewMode: 'single',
  defaultFitMode: 'height',
  backgroundColor: '#0f0f0f',
  translationLanguage: 'ko',
  overlayOpacity: 100,
  translationFontSize: 13,
  showOriginalText: false,
  libraryGroupBy: 'series',
}

function readJSON<T>(filePath: string, defaultValue: T): T {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'))
    }
  } catch {}
  return defaultValue
}

function writeJSON(filePath: string, data: unknown) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8')
}

export function getLibrary(): Library {
  ensureDirs()
  return readJSON<Library>(LIBRARY_FILE, { comics: [], lastUpdated: new Date().toISOString() })
}

export function saveComic(comic: Comic): void {
  ensureDirs()
  const library = getLibrary()
  const existingIndex = library.comics.findIndex(c => c.id === comic.id)
  if (existingIndex >= 0) {
    library.comics[existingIndex] = comic
  } else {
    // filePath 중복 방지
    const duplicatePath = library.comics.findIndex(c => c.filePath === comic.filePath)
    if (duplicatePath >= 0) {
      console.log('중복 파일 경로 무시:', comic.filePath)
      return
    }
    library.comics.unshift(comic)
  }
  library.lastUpdated = new Date().toISOString()
  writeJSON(LIBRARY_FILE, library)
}

export function removeComic(comicId: string): void {
  ensureDirs()
  const library = getLibrary()
  library.comics = library.comics.filter(c => c.id !== comicId)
  library.lastUpdated = new Date().toISOString()
  writeJSON(LIBRARY_FILE, library)

  // 번역 캐시도 삭제
  const translationFile = path.join(TRANSLATIONS_DIR, `${comicId}.json`)
  if (fs.existsSync(translationFile)) {
    fs.unlinkSync(translationFile)
  }
}

export function updateReadingProgress(comicId: string, progress: ReadingProgress): void {
  ensureDirs()
  const library = getLibrary()
  const comic = library.comics.find(c => c.id === comicId)
  if (comic) {
    comic.readingProgress = progress
    writeJSON(LIBRARY_FILE, library)
  }
}

export function getSettings(): AppSettings {
  ensureDirs()
  return { ...DEFAULT_SETTINGS, ...readJSON<Partial<AppSettings>>(SETTINGS_FILE, {}) }
}

export function saveSettings(settings: AppSettings): void {
  ensureDirs()
  writeJSON(SETTINGS_FILE, settings)
}

// ─── 배치 업데이트 (여러 comic 한 번에 저장) ─────────────────────────────────
export function batchUpdateComics(updates: Array<{ id: string; metadata: any }>): void {
  ensureDirs()
  const library = getLibrary()
  updates.forEach(({ id, metadata }) => {
    const comic = library.comics.find(c => c.id === id)
    if (comic) {
      comic.metadata = metadata
      comic.seriesKey = metadata.seriesTitle || comic.seriesKey
      if (metadata.number != null) {
        if (metadata.episodeType === 'volume') comic.volume = metadata.number
        else (comic as any).episode = metadata.number
      }
    }
  })
  library.lastUpdated = new Date().toISOString()
  writeJSON(LIBRARY_FILE, library)
}

// ─── 메타데이터 저장 ──────────────────────────────────────────────────────────
export function saveComicMetadata(comicId: string, metadata: any): void {
  ensureDirs()
  const library = getLibrary()
  const comic = library.comics.find(c => c.id === comicId)
  if (comic) {
    comic.metadata = metadata
    // seriesKey: 시리즈 제목으로 그룹핑 키 자동 설정
    if (metadata.seriesTitle) comic.seriesKey = metadata.seriesTitle
    else if (metadata.title) comic.seriesKey = metadata.title.replace(/\s*\d+\s*권.*$/, '').trim()
    if (metadata.volume) comic.volume = metadata.volume
    library.lastUpdated = new Date().toISOString()
    writeJSON(LIBRARY_FILE, library)
  }
}

// ─── 번역 캐시 영속화 ─────────────────────────────────────────────────────
export function saveTranslations(comicId: string, cache: Record<number, any>): void {
  ensureDirs()
  const file = path.join(TRANSLATIONS_DIR, `${comicId}.json`)
  writeJSON(file, cache)
}

export function loadTranslations(comicId: string): Record<number, any> {
  ensureDirs()
  const file = path.join(TRANSLATIONS_DIR, `${comicId}.json`)
  return readJSON<Record<number, any>>(file, {})
}
