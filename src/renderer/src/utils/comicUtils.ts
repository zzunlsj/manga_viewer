import { Comic } from '../store/appStore'

// ─── 파일명 파서 ──────────────────────────────────────────────────────────────
export function parseFilename(filename: string): {
  seriesTitle: string
  number?: number
  numberRange?: string
  episodeType: 'volume' | 'episode'
  author?: string
} {
  let name = filename.replace(/\.(zip|cbz|cbr|pdf)$/i, '')

  // ① 전각 문자 → 반각 변환 (일본어 전각 숫자/알파벳)
  name = name.replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
  name = name.replace(/　/g, ' ') // 전각 공백

  // ② 카테고리 태그 먼저 제거: (一般コミック), (Adult), (成年) 등
  // [작가명] 앞에 붙는 경우가 많으므로 작가 추출보다 먼저 처리
  name = name.replace(/^\([^)]{1,30}\)\s*/g, '').trim()
  name = name.replace(/^\([^)]{1,30}\)\s*/g, '').trim() // 두 번 반복 (중첩 제거)

  // ③ 작가명 추출: [작가名] 형식 (한글·영어·일본어 모두)
  let author: string | undefined
  const authorMatch = name.match(/^\[([^\]]+)\]\s*/)
  if (authorMatch) {
    author = authorMatch[1].trim()
    name = name.replace(authorMatch[0], '')
  }

  // ④ 언어·완결 태그 제거 (한/영/일 공통)
  name = name.replace(/\[(일문|日文|KR|EN|JP|英文|영문|한국어|Korean|Japanese|English)\]/gi, '')
  name = name.replace(/\[(완|完|완결|COMPLETE|complete|END|FIN)\]/gi, '')
  name = name.replace(/\(완\)/gi, '').trim()

  let number: number | undefined
  let numberRange: string | undefined
  let episodeType: 'volume' | 'episode' = 'volume'

  // ── 범위 패턴을 단일보다 먼저 체크 ──────────────────────────────────────────

  // A) 화/話/Episode 범위: "1~5화", "1-5話"
  const epRangeMatch = name.match(/\s*(\d+)\s*[~\-]\s*(\d+)\s*[화話]\s*(.*)$/i)
  if (epRangeMatch) {
    number = parseInt(epRangeMatch[1])
    numberRange = `${epRangeMatch[1]}-${epRangeMatch[2]}`
    episodeType = 'episode'
    name = name.slice(0, name.length - epRangeMatch[0].length).trim()
  }
  // B) 권/巻 범위: "1~5권", "1-5巻", "1~5"
  else if (name.match(/\s*\d+\s*[~\-]\s*\d+\s*(권|巻|$)/)) {
    const m = name.match(/\s*(\d+)\s*[~\-]\s*(\d+)\s*(권|巻)(.*)$/)
           || name.match(/\s*(\d+)\s*[~\-]\s*(\d+)\s*$/)
    if (m) {
      number = parseInt(m[1])
      numberRange = `${m[1]}-${m[2]}`
      episodeType = 'volume'
      name = name.slice(0, name.length - m[0].length).trim()
    }
  }
  // C) 화/話 단일: "5화", "第5話", "Episode 5", "Ep.5", "Ch.5", "Chapter 5"
  else if (
    name.match(/第?\d+\s*話/) ||
    name.match(/\d+\s*화/) ||
    name.match(/\b(episode|ep|ch|chapter)\.?\s*\d+\b/i)
  ) {
    const m = name.match(/第?(\d+)\s*話\s*(.*)$/)
           || name.match(/\s*(\d+)\s*화\s*(.*)$/)
           || name.match(/\b(?:episode|ep|ch|chapter)\.?\s*(\d+)\b\s*(.*)/i)
    if (m) {
      number = parseInt(m[1])
      episodeType = 'episode'
      name = name.replace(m[0], '').trim()
    }
  }
  // D) 권/巻 단일: "3권", "第3巻", "Vol.3", "#3", "Issue 3", "v03"
  else if (
    name.match(/第?\d+\s*巻/) ||
    name.match(/\d+\s*권/) ||
    name.match(/[Vv]ol\.?\s*\d+/) ||
    name.match(/#\s*\d+/) ||
    name.match(/\b[Vv]\d+\b/) ||
    name.match(/\b(issue|iss|vol|volume)\.?\s*\d+\b/i)
  ) {
    const m = name.match(/第?(\d+)\s*巻\s*(.*)$/)
           || name.match(/\s*(\d+)\s*권\s*(.*)$/)
           || name.match(/\s*[Vv]ol\.?\s*(\d+)\s*(.*)$/)
           || name.match(/\s*#\s*(\d+)\s*(.*)$/)
           || name.match(/\s*[Vv](\d+)\b\s*(.*)$/)
           || name.match(/\b(?:issue|iss|volume)\.?\s*(\d+)\b\s*(.*)/i)
    if (m) {
      number = parseInt(m[1])
      episodeType = 'volume'
      name = name.replace(m[0], '').trim()
    }
  }
  // E) 뒤에 숫자만: "Title 08" → 기본 권 처리
  else {
    const trailingNum = name.match(/\s+(\d{1,4})\s*$/)
    if (trailingNum) {
      number = parseInt(trailingNum[1])
      episodeType = 'volume'
      name = name.slice(0, name.length - trailingNum[0].length).trim()
    }
  }

  // ⑤ 정리: 완결 표시 / 판형 표기 제거 (한·영·일 공통)
  name = name.replace(/\s*(완결?|完|COMPLETE|complete|END|FIN|特装版|限定版|完全版|文庫版|新装版|愛蔵版)\s*$/gi, '')
  name = name.replace(/\s*[-_·]\s*$/, '').replace(/\s+/g, ' ').trim()

  return { seriesTitle: name || filename.replace(/\.[^.]+$/, ''), number, numberRange, episodeType, author }
}

// ─── 시리즈 제목 정규화 (한·영·일 공통) ─────────────────────────────────────
export function normalizeSeriesTitle(s: string): string {
  return s
    // 전각 → 반각
    .replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/　/g, ' ')
    .toLowerCase()
    // 공백·구분자 제거
    .replace(/[\s\-_·。·・･~〜]/g, '')
    // 한글·영숫자·일본어·한자만 유지 (특수기호 제거)
    .replace(/[^\w가-힣ぁ-ヿ一-鿿]/g, '')
}

// 기존 시리즈에서 매칭 키 찾기
export function findMatchingSeriesKey(newTitle: string, existingKeys: string[]): string | null {
  const norm = normalizeSeriesTitle(newTitle)
  if (!norm) return null
  for (const key of existingKeys) {
    if (normalizeSeriesTitle(key) === norm) return key
  }
  return null
}

// ─── 유틸 함수들 ──────────────────────────────────────────────────────────────
export function getCover(comic: Comic): string {
  return comic.metadata?.customCover || comic.coverImage || ''
}

export function getNumberLabel(comic: Comic): string {
  const meta = comic.metadata
  if (meta) {
    const n = meta.number ?? comic.volume ?? comic.episode
    if (!n) return ''
    const range = (meta as any).numberRange
    if (range) return meta.episodeType === 'episode' ? `${range}화` : `${range}권`
    return meta.episodeType === 'episode' ? `${n}화` : `${n}권`
  }
  const filename = comic.filePath?.split(/[\\/]/).pop() || comic.title
  const parsed = parseFilename(filename)
  if (!parsed.number) return ''
  if (parsed.numberRange) return parsed.episodeType === 'episode' ? `${parsed.numberRange}화` : `${parsed.numberRange}권`
  return parsed.episodeType === 'episode' ? `${parsed.number}화` : `${parsed.number}권`
}

export function getSortNumberFull(comic: Comic): number {
  const meta = comic.metadata
  if (meta?.number != null) return meta.number
  if (comic.volume != null) return comic.volume
  if (comic.episode != null) return comic.episode
  const filename = comic.filePath?.split(/[\\/]/).pop() || comic.title
  return parseFilename(filename).number ?? 0
}

export function getSeriesKey(comic: Comic): string {
  const title = comic.seriesKey || comic.metadata?.seriesTitle || ''
  if (title) return title
  const filename = comic.filePath?.split(/[\\/]/).pop() || comic.title
  return parseFilename(filename).seriesTitle || comic.title
}

export function getAuthorLabel(comic: Comic): string {
  const meta = comic.metadata
  if (!meta) return ''
  const { writer, artist, originator } = meta as any
  const parts: string[] = []
  if (originator && originator !== writer && originator !== artist) parts.push(`원작 ${originator}`)
  if (writer && writer === artist) parts.push(writer)
  else {
    if (writer) parts.push(`글 ${writer}`)
    if (artist && artist !== writer) parts.push(`그림 ${artist}`)
  }
  return parts.join(' / ')
}

export function getAllAuthors(comic: Comic): string[] {
  const meta = comic.metadata as any
  if (!meta) return []
  return [...new Set([meta.writer, meta.artist, meta.originator].filter(Boolean))]
}

export function hasAuthorMeta(comic: Comic): boolean {
  const meta = comic.metadata as any
  if (!meta) return false
  return !!(meta.writer || meta.artist || meta.originator)
}

export function getProgress(comic: Comic): number {
  return comic.pageCount > 0
    ? Math.round((comic.readingProgress.currentPage / comic.pageCount) * 100)
    : 0
}

// ─── 시리즈별 그룹핑 ──────────────────────────────────────────────────────────
function mergeMetadata(comics: Comic[]): any {
  const metas = comics.map(c => c.metadata).filter(Boolean)
  if (metas.length === 0) return undefined
  if (metas.length === 1) return metas[0]
  const merged: any = {}
  const keys = ['seriesTitle', 'writer', 'artist', 'originator', 'publishedAt', 'episodeType', 'customCover']
  keys.forEach(key => {
    const values = [...new Set(metas.map((m: any) => m[key]).filter(v => v != null && v !== ''))]
    if (values.length === 1) merged[key] = values[0]
  })
  merged.updatedAt = new Date().toISOString()
  return merged
}

export interface SeriesGroup {
  key: string
  normKey: string
  title: string
  author?: string
  comics: Comic[]
  coverComic: Comic
  episodeType: 'volume' | 'episode'
  mergedMeta?: any
}

export function groupBySeries(comics: Comic[]): { groups: SeriesGroup[]; standalone: Comic[] } {
  const map = new Map<string, { key: string; comics: Comic[] }>()
  comics.forEach(c => {
    const rawKey = getSeriesKey(c)
    const norm = normalizeSeriesTitle(rawKey)
    if (!norm) { return } // 빈 키 스킵
    if (!map.has(norm)) map.set(norm, { key: rawKey, comics: [] })
    map.get(norm)!.comics.push(c)
  })

  const groups: SeriesGroup[] = []
  const standalone: Comic[] = []

  map.forEach(({ key, comics: list }, norm) => {
    const sorted = [...list].sort((a, b) => getSortNumberFull(a) - getSortNumberFull(b))
    if (sorted.length >= 2) {
      const first = sorted[0]
      const filename0 = first.filePath?.split(/[\\/]/).pop() || first.title
      const parsed0 = parseFilename(filename0)
      const epType = first.metadata?.episodeType || parsed0.episodeType
      const mergedMeta = mergeMetadata(sorted)
      groups.push({
        key,
        normKey: norm,
        title: mergedMeta?.seriesTitle || key,
        author: getAuthorLabel(first) || undefined,
        comics: sorted,
        coverComic: first,
        episodeType: epType,
        mergedMeta,
      })
    } else {
      standalone.push(...sorted)
    }
  })

  groups.sort((a, b) => a.title.localeCompare(b.title, 'ko'))
  return { groups, standalone }
}

// ─── 작가별 그룹핑 ────────────────────────────────────────────────────────────
export interface AuthorGroup {
  author: string
  comics: Comic[]
  coverComic: Comic
}

export function groupByAuthor(comics: Comic[]): AuthorGroup[] {
  const map = new Map<string, Comic[]>()
  comics.filter(c => hasAuthorMeta(c)).forEach(c => {
    const authors = getAllAuthors(c)
    const authorKey = authors.join(', ')
    if (!map.has(authorKey)) map.set(authorKey, [])
    map.get(authorKey)!.push(c)
  })
  const groups: AuthorGroup[] = []
  map.forEach((list, author) => {
    groups.push({ author, comics: list, coverComic: list[0] })
  })
  groups.sort((a, b) => a.author.localeCompare(b.author, 'ko'))
  return groups
}
