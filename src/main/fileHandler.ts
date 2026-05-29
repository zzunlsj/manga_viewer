import * as fs from 'fs'
import * as path from 'path'
import * as unzipper from 'unzipper'

const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp']
const COMIC_EXTENSIONS = ['.cbz', '.cbr', '.pdf', '.zip']

export type FileType = 'cbz' | 'cbr' | 'pdf' | 'folder' | 'zip'

export interface ComicInfo {
  title: string
  filePath: string
  fileType: FileType
  pageCount: number
  coverImage: string
}

// ─── ZIP 디렉토리 캐시 (핵심 최적화) ───────────────────────────────────────
// ZIP을 열 때마다 Central Directory를 파싱하는 비용을 없앰
interface ZipCache {
  entries: unzipper.File[]
  cachedAt: number
}
const zipCache = new Map<string, ZipCache>()
const CACHE_TTL = 5 * 60 * 1000 // 5분

async function getZipEntries(filePath: string): Promise<unzipper.File[]> {
  const now = Date.now()
  const cached = zipCache.get(filePath)
  if (cached && now - cached.cachedAt < CACHE_TTL) {
    return cached.entries
  }
  const dir = await unzipper.Open.file(filePath)
  const entries = dir.files
    .filter(f => !f.type.startsWith('Directory') && isImageFile(path.basename(f.path)))
    .sort((a, b) => naturalSort(a.path, b.path))
  zipCache.set(filePath, { entries, cachedAt: now })
  return entries
}

// ─── 페이지 이미지 캐시 (base64) ──────────────────────────────────────────
// 한번 추출한 이미지는 재추출 없이 메모리에서 바로 반환
interface PageCache {
  data: string
  cachedAt: number
}
const pageCache = new Map<string, PageCache>()
const PAGE_CACHE_TTL = 30 * 60 * 1000 // 30분
const MAX_PAGE_CACHE = 100             // 최대 100페이지 캐시

function getPageCacheKey(filePath: string, pageIndex: number): string {
  return `${filePath}::${pageIndex}`
}

function setPageCache(key: string, data: string) {
  // 캐시 용량 초과 시 가장 오래된 항목 제거
  if (pageCache.size >= MAX_PAGE_CACHE) {
    const oldestKey = [...pageCache.entries()]
      .sort((a, b) => a[1].cachedAt - b[1].cachedAt)[0][0]
    pageCache.delete(oldestKey)
  }
  pageCache.set(key, { data, cachedAt: Date.now() })
}

// ─── 유틸 함수 ────────────────────────────────────────────────────────────
function isImageFile(filename: string): boolean {
  return IMAGE_EXTENSIONS.includes(path.extname(filename).toLowerCase())
}

function isComicFile(filename: string): boolean {
  return COMIC_EXTENSIONS.includes(path.extname(filename).toLowerCase())
}

function naturalSort(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
}

function toBase64(buf: Buffer, filename: string): string {
  const ext = path.extname(filename).slice(1).replace('jpg', 'jpeg')
  return `data:image/${ext};base64,${buf.toString('base64')}`
}

// ─── ZIP 분석 ──────────────────────────────────────────────────────────────
async function analyzeZip(filePath: string): Promise<ComicInfo> {
  const title = path.basename(filePath, path.extname(filePath))
  try {
    const entries = await getZipEntries(filePath)
    const coverImage = entries.length > 0
      ? toBase64(await entries[0].buffer(), entries[0].path)
      : ''
    return { title, filePath, fileType: 'cbz', pageCount: entries.length, coverImage }
  } catch {
    return { title, filePath, fileType: 'cbz', pageCount: 0, coverImage: '' }
  }
}

// ─── 폴더 분석 ────────────────────────────────────────────────────────────
async function analyzeFolder(folderPath: string): Promise<ComicInfo | ComicInfo[]> {
  let items: string[]
  try { items = fs.readdirSync(folderPath) } catch { return [] }

  const imageFiles = items.filter(isImageFile).sort(naturalSort)
  const subFolders = items.filter(item => {
    try { return fs.statSync(path.join(folderPath, item)).isDirectory() } catch { return false }
  }).sort(naturalSort)
  const comicFiles = items.filter(f => {
    try { return isComicFile(f) && !fs.statSync(path.join(folderPath, f)).isDirectory() }
    catch { return false }
  }).sort(naturalSort)

  const title = path.basename(folderPath)

  if (imageFiles.length > 3 && subFolders.length === 0 && comicFiles.length === 0) {
    try {
      const firstImg = path.join(folderPath, imageFiles[0])
      const data = fs.readFileSync(firstImg)
      const coverImage = toBase64(data, imageFiles[0])
      return { title, filePath: folderPath, fileType: 'folder', pageCount: imageFiles.length, coverImage }
    } catch { return [] }
  }

  const results: ComicInfo[] = []
  for (const f of comicFiles) {
    try {
      const info = await handleFileOpen(path.join(folderPath, f))
      if (info) results.push(info)
    } catch {}
  }
  for (const sub of subFolders) {
    try {
      const info = await analyzeFolder(path.join(folderPath, sub))
      if (Array.isArray(info)) results.push(...info)
      else results.push(info)
    } catch {}
  }
  return results
}

// ─── PDF 페이지 수 카운트 (렌더링 없이 구조 파싱) ───────────────────────
function getPdfPageCount(filePath: string): number {
  try {
    const buf = fs.readFileSync(filePath)
    const s = buf.toString('binary')
    // /Count N이 Pages 딕셔너리의 총 페이지 수 — 여러 개 있으면 가장 큰 값
    const matches = [...s.matchAll(/\/Count\s+(\d+)/g)]
    if (matches.length > 0) {
      return Math.max(...matches.map(m => parseInt(m[1])))
    }
    return 0
  } catch {
    return 0
  }
}

// ─── Public API ───────────────────────────────────────────────────────────
export async function handleFileOpen(filePath: string): Promise<ComicInfo | null> {
  const ext = path.extname(filePath).toLowerCase()
  try {
    if (ext === '.cbz' || ext === '.zip') return await analyzeZip(filePath)
    if (ext === '.cbr') {
      return { title: path.basename(filePath, ext), filePath, fileType: 'cbr', pageCount: 0, coverImage: '' }
    }
    if (ext === '.pdf') {
      const pageCount = getPdfPageCount(filePath)
      return { title: path.basename(filePath, ext), filePath, fileType: 'pdf', pageCount, coverImage: '' }
    }
  } catch (e) { console.error('handleFileOpen error:', e) }
  return null
}

// ─── PDF 원본 데이터 반환 (renderer에서 pdfjs로 직접 렌더링용) ──────────
export function getPdfFileData(filePath: string): string {
  const buf = fs.readFileSync(filePath)
  return `data:application/pdf;base64,${buf.toString('base64')}`
}

export async function handleFolderOpen(folderPath: string): Promise<ComicInfo | ComicInfo[]> {
  return analyzeFolder(folderPath)
}

export async function extractPages(filePath: string, fileType: FileType): Promise<{ paths: string[], count: number }> {
  if (fileType === 'cbz' || fileType === 'zip') {
    try {
      const entries = await getZipEntries(filePath)
      return { paths: entries.map(e => e.path), count: entries.length }
    } catch { return { paths: [], count: 0 } }
  }
  if (fileType === 'folder') {
    const files = fs.readdirSync(filePath).filter(isImageFile).sort(naturalSort).map(f => path.join(filePath, f))
    return { paths: files, count: files.length }
  }
  return { paths: [], count: 0 }
}

// 단일 페이지 이미지 반환 (캐시 우선)
export async function getPageImage(filePath: string, fileType: FileType, pageIndex: number): Promise<string> {
  const cacheKey = getPageCacheKey(filePath, pageIndex)
  const cached = pageCache.get(cacheKey)
  if (cached && Date.now() - cached.cachedAt < PAGE_CACHE_TTL) {
    return cached.data
  }

  try {
    let data = ''

    if (fileType === 'cbz' || fileType === 'zip') {
      const entries = await getZipEntries(filePath)
      if (pageIndex >= entries.length) return ''
      const buf = await entries[pageIndex].buffer()
      data = toBase64(buf, entries[pageIndex].path)
    } else if (fileType === 'folder') {
      const files = fs.readdirSync(filePath).filter(isImageFile).sort(naturalSort)
      if (pageIndex >= files.length) return ''
      const buf = fs.readFileSync(path.join(filePath, files[pageIndex]))
      data = toBase64(buf, files[pageIndex])
    } else if (fileType === 'cbr') {
      const { createExtractorFromFile } = await import('node-unrar-js')
      const extractor = await createExtractorFromFile({ filepath: filePath })
      const list = extractor.getFileList()
      const headers = [...list.fileHeaders]
        .filter(h => isImageFile(h.name))
        .sort((a, b) => naturalSort(a.name, b.name))
      if (pageIndex >= headers.length) return ''
      const extracted = extractor.extract({ files: [headers[pageIndex].name] })
      const files = [...extracted.files]
      if (!files.length || !files[0].extraction) return ''
      const buf = Buffer.from(files[0].extraction)
      data = toBase64(buf, headers[pageIndex].name)
    }

    if (data) setPageCache(cacheKey, data)
    return data
  } catch (e) {
    console.error('getPageImage error:', pageIndex, e)
    return ''
  }
}

// ─── 여러 페이지 병렬 로드 (새 API) ─────────────────────────────────────
export async function getPageImages(
  filePath: string,
  fileType: FileType,
  pageIndices: number[]
): Promise<Record<number, string>> {
  const results: Record<number, string> = {}

  if (fileType === 'cbz' || fileType === 'zip') {
    // ZIP은 entries를 한 번만 가져오고 병렬로 buffer 추출
    const entries = await getZipEntries(filePath)
    await Promise.all(
      pageIndices.map(async idx => {
        if (idx < 0 || idx >= entries.length) return
        const cacheKey = getPageCacheKey(filePath, idx)
        const cached = pageCache.get(cacheKey)
        if (cached && Date.now() - cached.cachedAt < PAGE_CACHE_TTL) {
          results[idx] = cached.data
          return
        }
        try {
          const buf = await entries[idx].buffer()
          const data = toBase64(buf, entries[idx].path)
          setPageCache(cacheKey, data)
          results[idx] = data
        } catch {}
      })
    )
  } else {
    // 다른 포맷은 순차 로드 (병렬화 효과 낮음)
    for (const idx of pageIndices) {
      results[idx] = await getPageImage(filePath, fileType, idx)
    }
  }
  return results
}

// 캐시 초기화 (만화 변경 시)
export function clearPageCache(filePath?: string) {
  if (filePath) {
    for (const key of pageCache.keys()) {
      if (key.startsWith(filePath)) pageCache.delete(key)
    }
  } else {
    pageCache.clear()
  }
}
