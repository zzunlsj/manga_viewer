import { useState, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppStore, Comic } from '../store/appStore'
import { useViewerStore } from '../store/viewerStore'
import SettingsModal from '../components/SettingsModal'
import MetadataModal from '../components/MetadataModal'
import { generateId } from '../utils/id'
import {
  parseFilename, getCover, getNumberLabel, getAuthorLabel,
  groupBySeries, groupByAuthor, SeriesGroup, AuthorGroup,
  findMatchingSeriesKey, getSeriesKey, normalizeSeriesTitle,
  hasAuthorMeta, getAllAuthors
} from '../utils/comicUtils'

declare global { interface Window { api: any } }

type Tab = 'home' | 'series' | 'standalone' | 'author'

export default function Library() {
  const navigate = useNavigate()
  const { comics, addComic, removeComic, setCurrentComic, searchQuery, setSearchQuery, settings } = useAppStore()
  const { reset, setDirection } = useViewerStore()

  const [tab, setTab] = useState<Tab>('home')
  const [isAdding, setIsAdding] = useState(false)
  const [isGrouping, setIsGrouping] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [metadataComic, setMetadataComic] = useState<Comic | null>(null)
  const [contextMenu, setContextMenu] = useState<{
    x: number; y: number; comic: Comic
    source?: 'recent' | 'other'   // 'recent' 일 때만 최근 읽기 제거 메뉴 표시
  } | null>(null)

  const { groups, standalone } = useMemo(() => groupBySeries(comics), [comics])
  const authorGroups = useMemo(() => groupByAuthor(comics), [comics])

  const recentComics = useMemo(() => {
    // 1. 읽기 기록 있는 것만, 최신 순 정렬
    const sorted = [...comics]
      .filter(c => c.readingProgress.lastReadAt)
      .sort((a, b) =>
        new Date(b.readingProgress.lastReadAt).getTime() -
        new Date(a.readingProgress.lastReadAt).getTime()
      )

    // 2. 시리즈 중복 제거 - 같은 시리즈에서 가장 최근 1권만 남김
    const seenSeries = new Set<string>()
    const result: Comic[] = []

    for (const comic of sorted) {
      const key = getSeriesKey(comic)
      // 같은 시리즈 키를 가진 comic이 2개 이상인지 확인 (실제 시리즈인지)
      const isSeries = comics.filter(c => getSeriesKey(c) === key).length >= 2

      if (isSeries) {
        if (!seenSeries.has(key)) {
          seenSeries.add(key)
          result.push(comic) // 시리즈에서 가장 최근 읽은 1권만
        }
      } else {
        result.push(comic) // 단독 작품은 모두 표시
      }

      if (result.length >= 20) break
    }

    return result
  }, [comics])

  const filteredComics = useMemo(() => {
    if (!searchQuery) return []
    const q = searchQuery.toLowerCase()
    return comics.filter(c => {
      const targets = [
        c.title, c.metadata?.seriesTitle, c.metadata?.writer,
        c.metadata?.artist, (c.metadata as any)?.originator
      ].filter(Boolean).join(' ')
      return targets.toLowerCase().includes(q)
    })
  }, [comics, searchQuery])

  // ─── 파일 추가 ────────────────────────────────────────────────────────────────
  const addComicToLibrary = async (info: any) => {
    const comic: Comic = {
      id: generateId(), title: info.title, filePath: info.filePath,
      fileType: info.fileType, coverImage: info.coverImage || '',
      pageCount: info.pageCount || 0, addedAt: new Date().toISOString(),
      readingProgress: { currentPage: 0, lastReadAt: '', isCompleted: false },
      readingConfig: { direction: 'rtl', spreadOffset: 0 },
    }
    const filename = info.filePath?.split(/[\\/]/).pop() || info.title
    const parsed = parseFilename(filename)
    comic.volume = parsed.episodeType === 'volume' ? parsed.number : undefined
    comic.episode = parsed.episodeType === 'episode' ? parsed.number : undefined

    const currentComics = useAppStore.getState().comics
    const existingKeys = [...new Set(currentComics.map(c => getSeriesKey(c)).filter(Boolean))]
    const matchedKey = findMatchingSeriesKey(parsed.seriesTitle, existingKeys)
    comic.seriesKey = matchedKey || parsed.seriesTitle

    addComic(comic)
    await window.api.saveComic(comic)

    let writer: string | undefined = parsed.author
    let artist: string | undefined = parsed.author
    let originator: string | undefined
    let extractedSeriesTitle = parsed.seriesTitle
    let extractedNumber = parsed.number
    let extractedEpisodeType = parsed.episodeType

    if (settings.apiKey && info.coverImage) {
      try {
        const ex = await window.api.extractMetadataFromCover(info.coverImage, settings.apiKey)
        if (ex?.seriesTitle) {
          extractedSeriesTitle = ex.seriesTitle
          if (ex.number != null) extractedNumber = ex.number
          if (ex.episodeType) extractedEpisodeType = ex.episodeType
          if (ex.writer && ex.artist) { writer = ex.writer; artist = ex.artist }
          else if (ex.writer) { writer = ex.writer; artist = ex.writer }
          else if (ex.artist) { writer = ex.artist; artist = ex.artist }
          if (ex.originator) originator = ex.originator
        }
      } catch {}
    }

    const latestComics = useAppStore.getState().comics
    const latestKeys = [...new Set(latestComics.map(c => getSeriesKey(c)).filter(Boolean))]
    const matchedKey2 = findMatchingSeriesKey(extractedSeriesTitle, latestKeys)
    const finalKey = matchedKey2 || extractedSeriesTitle

    const metadata = {
      seriesTitle: finalKey, number: extractedNumber, episodeType: extractedEpisodeType,
      writer, artist, originator, autoExtracted: !!settings.apiKey,
      updatedAt: new Date().toISOString(),
    }
    await window.api.saveMetadata(comic.id, metadata)
    const updated = { ...comic, metadata, seriesKey: finalKey }
    useAppStore.getState().addComic(updated)
    await window.api.saveComic(updated)
  }

  const handleAddFile = async () => {
    setIsAdding(true)
    try {
      const paths = await window.api.openFile()
      if (!paths) return
      for (const p of paths) {
        const exists = useAppStore.getState().comics.find(c => c.filePath === p)
        if (exists) continue // 이미 등록됨 → 스킵
        const info = await window.api.analyzeFile(p)
        if (info) await addComicToLibrary(info)
      }
    } catch (err) {
      console.error('파일 추가 오류:', err)
    } finally {
      setIsAdding(false)
    }
  }

  const handleAddFolder = async () => {
    setIsAdding(true)
    let addedCount = 0
    let skippedCount = 0
    try {
      const folderPath = await window.api.openFolder()
      if (!folderPath) return

      const info = await window.api.analyzeFolder(folderPath)
      const items = Array.isArray(info) ? info : [info]

      if (items.length === 0) {
        alert('이 폴더에서 만화 파일을 찾을 수 없어요.\nCBZ, CBR, PDF, ZIP 파일이나 이미지 폴더를 선택해주세요.')
        return
      }

      for (const item of items) {
        if (!item || !item.filePath) continue
        // 중복 체크
        const exists = useAppStore.getState().comics.find(c => c.filePath === item.filePath)
        if (exists) { skippedCount++; continue }
        await addComicToLibrary(item)
        addedCount++
      }

      if (addedCount === 0 && skippedCount > 0) {
        alert(`${skippedCount}개 파일이 이미 등록되어 있어요.`)
      } else if (addedCount > 0) {
        const msg = skippedCount > 0
          ? `${addedCount}개 추가됨 (${skippedCount}개는 이미 등록됨)`
          : `${addedCount}개 파일이 추가됐어요`
        console.log(msg)
      }
    } catch (err) {
      console.error('폴더 추가 오류:', err)
      alert('폴더를 불러오는 중 오류가 발생했어요: ' + String(err))
    } finally {
      setIsAdding(false)
    }
  }

  const openComic = (comic: Comic) => {
    reset(); setCurrentComic(comic); setDirection(comic.readingConfig.direction)
    navigate(`/viewer/${comic.id}`)
  }
  const openSeries = (group: SeriesGroup) => navigate(`/series/${encodeURIComponent(group.key)}`)
  const openAuthor = (author: string) => navigate(`/author/${encodeURIComponent(author)}`)

  const handleRemove = async (comic: Comic) => {
    removeComic(comic.id); await window.api.removeComic(comic.id); setContextMenu(null)
  }

  // 최근 읽기 기록만 삭제 (라이브러리는 유지, lastReadAt만 초기화)
  const handleRemoveFromRecent = async (comic: Comic) => {
    const clearedProgress = { ...comic.readingProgress, lastReadAt: '' }
    await window.api.updateReadingProgress(comic.id, clearedProgress)
    const updated = { ...comic, readingProgress: clearedProgress }
    useAppStore.getState().addComic(updated)
    setContextMenu(null)
  }

  const handleMetadataSave = (comicId: string, metadata: any) => {
    const comic = comics.find(c => c.id === comicId); if (!comic) return
    const allKeys = [...new Set(comics.map(c => getSeriesKey(c)).filter(Boolean))]
    const matchedKey = findMatchingSeriesKey(metadata.seriesTitle, allKeys)
    const finalKey = matchedKey || metadata.seriesTitle
    const finalMeta = { ...metadata, seriesTitle: finalKey }
    const updated = {
      ...comic, metadata: finalMeta, seriesKey: finalKey,
      volume: metadata.episodeType === 'volume' ? metadata.number : undefined,
      episode: metadata.episodeType === 'episode' ? metadata.number : undefined,
    }
    useAppStore.getState().addComic(updated)
    window.api.saveComic(updated)
    window.api.saveMetadata(comicId, finalMeta)
  }

  const applySeriesGroupingToAll = async () => {
    const allComics = useAppStore.getState().comics
    const parsedList = allComics.map(c => {
      const fn = c.filePath?.split(/[\\/]/).pop() || c.title
      return { comic: c, p: parseFilename(fn) }
    })
    const countMap = new Map<string, number>()
    parsedList.forEach(({ p }) => {
      const norm = normalizeSeriesTitle(p.seriesTitle)
      countMap.set(norm, (countMap.get(norm) || 0) + 1)
    })
    const registeredKeys = [...new Set(allComics.map(c => c.seriesKey || c.metadata?.seriesTitle || '').filter(Boolean))]
    const batchUpdates: Array<{ id: string; metadata: any }> = []
    const storeUpdates: Comic[] = []
    parsedList.forEach(({ comic, p }) => {
      const norm = normalizeSeriesTitle(p.seriesTitle)
      const count = countMap.get(norm) || 0
      const alreadyGrouped = !!(comic.seriesKey || comic.metadata?.seriesTitle)
      const matchedKey = findMatchingSeriesKey(p.seriesTitle, registeredKeys)
      if (!alreadyGrouped && (count >= 2 || matchedKey)) {
        const finalKey = matchedKey || p.seriesTitle
        const meta = { seriesTitle: finalKey, number: p.number, episodeType: p.episodeType, writer: p.author, artist: p.author, autoExtracted: false, updatedAt: new Date().toISOString() }
        batchUpdates.push({ id: comic.id, metadata: meta })
        storeUpdates.push({ ...comic, metadata: meta, seriesKey: finalKey, volume: p.episodeType === 'volume' ? p.number : undefined, episode: p.episodeType === 'episode' ? p.number : undefined })
      }
    })
    if (batchUpdates.length > 0) {
      await window.api.batchUpdateMetadata(batchUpdates)
      storeUpdates.forEach(c => useAppStore.getState().addComic(c))
    }
    // 같은 시리즈 제목 병합
    const allComics2 = useAppStore.getState().comics
    const normMap = new Map<string, Comic[]>()
    allComics2.forEach(c => {
      const key = getSeriesKey(c); const norm = normalizeSeriesTitle(key)
      if (!normMap.has(norm)) normMap.set(norm, [])
      normMap.get(norm)!.push(c)
    })
    const batchUpdates2: Array<{ id: string; metadata: any }> = []
    const storeUpdates2: Comic[] = []
    normMap.forEach((list) => {
      if (list.length < 2) return
      const rep = list.find(c => c.metadata?.seriesTitle) || list[0]
      const canonKey = rep.metadata?.seriesTitle || getSeriesKey(rep)
      list.forEach(c => {
        if (getSeriesKey(c) !== canonKey) {
          const fn = c.filePath?.split(/[\\/]/).pop() || c.title
          const p = parseFilename(fn)
          const meta = { ...(c.metadata || {}), seriesTitle: canonKey, number: c.metadata?.number ?? p.number, episodeType: c.metadata?.episodeType ?? p.episodeType, updatedAt: new Date().toISOString() }
          batchUpdates2.push({ id: c.id, metadata: meta })
          storeUpdates2.push({ ...c, metadata: meta, seriesKey: canonKey })
        }
      })
    })
    if (batchUpdates2.length > 0) {
      await (window.api as any).batchUpdateMetadata(batchUpdates2)
      storeUpdates2.forEach(c => useAppStore.getState().addComic(c))
    }
  }

  const TAB_LABELS: Record<Tab, string> = { home: '홈', series: '시리즈', standalone: '단독 작품', author: '작가' }

  return (
    <div className="flex flex-col h-full" style={{ background: '#0a0a0a' }}>
      {/* ─── 네비게이션 ─── */}
      <nav className="flex items-center gap-2 px-5 flex-shrink-0"
        style={{ height: 48, paddingRight: 160, background: '#0a0a0a', borderBottom: '1px solid rgba(255,255,255,0.06)', position: 'sticky', top: 0, zIndex: 10, WebkitAppRegion: 'drag' } as any}>
        <span className="text-sm font-bold flex-shrink-0" style={{ color: 'white', WebkitAppRegion: 'no-drag' } as any}>📚</span>
        <div className="flex gap-0.5 flex-shrink-0" style={{ WebkitAppRegion: 'no-drag' } as any}>
          {(['home', 'series', 'standalone', 'author'] as Tab[]).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className="px-3 py-1 rounded-full text-xs font-medium transition-all"
              style={{ background: tab === t ? 'white' : 'transparent', color: tab === t ? '#0a0a0a' : 'rgba(255,255,255,0.65)' }}>
              {TAB_LABELS[t]}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        <div className="flex items-center gap-2 flex-shrink-0" style={{ WebkitAppRegion: 'no-drag' } as any}>
          <div className="relative">
            <input type="text" placeholder="검색..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
              className="h-7 pl-7 pr-3 text-xs rounded-full outline-none"
              style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.12)', color: 'white', width: searchQuery ? 180 : 110, transition: 'width 0.3s' }} />
            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs opacity-40">🔍</span>
          </div>
          <button onClick={async () => { setIsGrouping(true); await applySeriesGroupingToAll(); setIsGrouping(false) }}
            disabled={isGrouping}
            className="text-xs px-2.5 py-1 rounded-full font-medium transition-all flex-shrink-0"
            style={{ background: 'rgba(74,158,255,0.2)', color: 'rgba(74,158,255,0.9)', border: '1px solid rgba(74,158,255,0.3)' }}>
            {isGrouping ? '↻' : '🗂'} {isGrouping ? '정리 중...' : '시리즈 정리'}
          </button>
          <button onClick={handleAddFile} disabled={isAdding}
            className="text-xs px-2.5 py-1 rounded-full font-medium transition-all flex-shrink-0"
            style={{ background: 'rgba(255,255,255,0.12)', color: 'rgba(255,255,255,0.8)', WebkitAppRegion: 'no-drag' } as any}>
            {isAdding ? '↻' : '+ 파일'}
          </button>
          <button onClick={handleAddFolder} disabled={isAdding}
            className="text-xs px-2.5 py-1 rounded-full font-medium transition-all flex-shrink-0"
            style={{ background: 'rgba(255,255,255,0.12)', color: 'rgba(255,255,255,0.8)', WebkitAppRegion: 'no-drag' } as any}>
            + 폴더
          </button>
          <button onClick={() => setSettingsOpen(true)}
            className="w-7 h-7 flex items-center justify-center rounded-full text-sm"
            style={{ color: 'rgba(255,255,255,0.5)' }}
            onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.1)')}
            onMouseLeave={e => (e.currentTarget.style.background = '')}>⚙️</button>
        </div>
      </nav>

      {/* ─── 콘텐츠 ─── */}
      <div className="flex-1 overflow-y-auto" style={{ scrollbarWidth: 'none' }}>
        {/* 검색 결과 */}
        {searchQuery && (
          <div className="px-7 py-5">
            <div className="text-sm font-bold mb-4" style={{ color: 'white' }}>"{searchQuery}" 검색 결과 {filteredComics.length}건</div>
            <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))' }}>
              {filteredComics.map(c => <ComicCard key={c.id} comic={c} onOpen={openComic} onMeta={() => setMetadataComic(c)} onRemove={handleRemove} setContextMenu={setContextMenu} />)}
            </div>
            {filteredComics.length === 0 && <div className="text-center py-16 text-sm" style={{ color: 'rgba(255,255,255,0.3)' }}>결과 없음</div>}
          </div>
        )}

        {!searchQuery && (
          <>
            {tab === 'home' && <HomeTab recentComics={recentComics} groups={groups} standalone={standalone} onOpenComic={openComic} onOpenSeries={openSeries} onMeta={setMetadataComic} onRemove={handleRemove} setContextMenu={setContextMenu} onAddFile={handleAddFile} onAddFolder={handleAddFolder} isAdding={isAdding} hasComics={comics.length > 0} />}
            {tab === 'series' && <SeriesOnlyTab groups={groups} onOpenSeries={openSeries} onOpenComic={openComic} onMeta={setMetadataComic} onRemove={handleRemove} setContextMenu={setContextMenu} />}
            {tab === 'standalone' && <StandaloneTab standalone={standalone} onOpenComic={openComic} onMeta={setMetadataComic} onRemove={handleRemove} setContextMenu={setContextMenu} />}
            {tab === 'author' && <AuthorTab authorGroups={authorGroups} onOpenAuthor={openAuthor} />}
          </>
        )}
      </div>

      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
      {metadataComic && <MetadataModal comic={metadataComic} onClose={() => setMetadataComic(null)} onSave={handleMetadataSave} />}

      {contextMenu && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setContextMenu(null)} />
          <div className="fixed z-50 py-1 rounded-xl shadow-2xl overflow-hidden"
            style={{ left: contextMenu.x, top: contextMenu.y, background: '#2a2a2a', border: '1px solid rgba(255,255,255,0.1)', minWidth: 160 }}>
            <CtxBtn onClick={() => openComic(contextMenu.comic)}>📖 열기</CtxBtn>
            <CtxBtn onClick={() => { setMetadataComic(contextMenu.comic); setContextMenu(null) }}>✏️ 정보 편집</CtxBtn>
            {/* 최근 읽은 섹션에서만 표시 */}
            {contextMenu.source === 'recent' && (
              <CtxBtn onClick={() => handleRemoveFromRecent(contextMenu.comic)}>
                🕐 최근 목록에서 제거
              </CtxBtn>
            )}
            <div style={{ height: 1, background: 'rgba(255,255,255,0.08)', margin: '4px 0' }} />
            <CtxBtn onClick={() => handleRemove(contextMenu.comic)} danger>🗑️ 삭제</CtxBtn>
          </div>
        </>
      )}
    </div>
  )
}

// ─── 홈 탭 ────────────────────────────────────────────────────────────────────
function HomeTab({ recentComics, groups, standalone, onOpenComic, onOpenSeries, onMeta, onRemove, setContextMenu, onAddFile, onAddFolder, isAdding, hasComics }: any) {
  if (!hasComics) return (
    <div className="flex flex-col items-center justify-center h-full gap-6 py-32">
      <div className="text-8xl opacity-10">📚</div>
      <div className="text-2xl font-bold" style={{ color: 'rgba(255,255,255,0.4)' }}>만화책을 추가해주세요</div>
      <div className="flex gap-3 mt-2">
        <button onClick={onAddFile} disabled={isAdding} className="px-6 py-3 rounded-full text-sm font-semibold" style={{ background: 'white', color: '#0a0a0a' }}>+ 파일 추가</button>
        <button onClick={onAddFolder} disabled={isAdding} className="px-6 py-3 rounded-full text-sm font-semibold" style={{ background: 'rgba(255,255,255,0.15)', color: 'white' }}>+ 폴더 추가</button>
      </div>
    </div>
  )
  return (
    <div className="pb-16">
      {recentComics.length > 0 && (
        <HorizontalRow title="최근 읽은 작품">
          {recentComics.map((c: Comic) => (
            <ComicCard key={c.id} comic={c} onOpen={onOpenComic} onMeta={() => onMeta(c)} onRemove={onRemove}
              setContextMenu={v => setContextMenu(v ? { ...v, source: 'recent' } : null)} />
          ))}
        </HorizontalRow>
      )}
      {groups.length > 0 && (
        <HorizontalRow title="시리즈">
          {groups.map((g: SeriesGroup) => <SeriesCard key={g.key} group={g} onClick={() => onOpenSeries(g)} />)}
        </HorizontalRow>
      )}
      {standalone.length > 0 && (
        <HorizontalRow title="단독 작품">
          {standalone.map((c: Comic) => <ComicCard key={c.id} comic={c} onOpen={onOpenComic} onMeta={() => onMeta(c)} onRemove={onRemove} setContextMenu={setContextMenu} />)}
        </HorizontalRow>
      )}
    </div>
  )
}

// ─── 시리즈 탭 (시리즈만) ─────────────────────────────────────────────────────
function SeriesOnlyTab({ groups, onOpenSeries, onOpenComic, onMeta, onRemove, setContextMenu }: any) {
  return (
    <div className="px-7 py-6 pb-16">
      {groups.length === 0 ? (
        <div className="text-center py-24 text-sm" style={{ color: 'rgba(255,255,255,0.3)' }}>시리즈로 분류된 작품이 없어요<br /><span style={{ fontSize: 11 }}>같은 시리즈 제목을 입력하면 자동으로 묶입니다</span></div>
      ) : (
        <>
          <div className="text-sm font-bold mb-5" style={{ color: 'white' }}>시리즈 ({groups.length})</div>
          <div className="grid gap-5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(155px, 1fr))' }}>
            {groups.map((g: SeriesGroup) => <SeriesCard key={g.key} group={g} onClick={() => onOpenSeries(g)} large />)}
          </div>
        </>
      )}
    </div>
  )
}

// ─── 단독 작품 탭 ─────────────────────────────────────────────────────────────
function StandaloneTab({ standalone, onOpenComic, onMeta, onRemove, setContextMenu }: any) {
  return (
    <div className="px-7 py-6 pb-16">
      {standalone.length === 0 ? (
        <div className="text-center py-24 text-sm" style={{ color: 'rgba(255,255,255,0.3)' }}>단독 작품이 없어요</div>
      ) : (
        <>
          <div className="text-sm font-bold mb-5" style={{ color: 'white' }}>단독 작품 ({standalone.length})</div>
          <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))' }}>
            {standalone.map((c: Comic) => (
              <ComicCard key={c.id} comic={c} onOpen={onOpenComic} onMeta={() => onMeta(c)} onRemove={onRemove} setContextMenu={setContextMenu} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

// ─── 작가 탭 (작가 메타 있는 것만) ────────────────────────────────────────────
function AuthorTab({ authorGroups, onOpenAuthor }: any) {
  return (
    <div className="px-7 py-6 pb-16">
      {authorGroups.length === 0 ? (
        <div className="text-center py-24 text-sm" style={{ color: 'rgba(255,255,255,0.3)' }}>
          작가 정보가 입력된 작품이 없어요<br />
          <span style={{ fontSize: 11 }}>우클릭 → 정보 편집에서 작가를 입력해주세요</span>
        </div>
      ) : (
        <>
          <div className="text-sm font-bold mb-5" style={{ color: 'white' }}>작가 ({authorGroups.length}명)</div>
          <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
            {authorGroups.map((ag: AuthorGroup) => {
              const meta = ag.coverComic.metadata as any
              const roles: string[] = []
              if (meta?.writer) roles.push(`글 ${meta.writer}`)
              if (meta?.artist && meta.artist !== meta?.writer) roles.push(`그림 ${meta.artist}`)
              if (meta?.originator && meta.originator !== meta?.writer && meta.originator !== meta?.artist) roles.push(`원작 ${meta.originator}`)
              return (
                <button key={ag.author} onClick={() => onOpenAuthor(ag.author)}
                  className="flex items-center gap-3 rounded-xl p-3 text-left transition-all"
                  style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)' }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.1)')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.05)')}>
                  <div className="rounded-lg overflow-hidden flex-shrink-0" style={{ width: 48, height: 64, background: 'rgba(255,255,255,0.05)' }}>
                    {getCover(ag.coverComic) && <img src={getCover(ag.coverComic)} alt="" className="w-full h-full object-cover" />}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate" style={{ color: 'white' }}>{ag.author}</div>
                    <div className="text-[10px] mt-0.5" style={{ color: 'rgba(255,255,255,0.4)' }}>{ag.comics.length}작품</div>
                    {roles.length > 0 && (
                      <div className="text-[10px] mt-1 truncate" style={{ color: 'rgba(74,158,255,0.7)' }}>{roles.slice(0, 2).join(' · ')}</div>
                    )}
                  </div>
                </button>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

// ─── 공통 컴포넌트 ────────────────────────────────────────────────────────────
function HorizontalRow({ title, children }: { title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const scroll = (dir: number) => ref.current?.scrollBy({ left: dir * 500, behavior: 'smooth' })
  return (
    <div className="mb-8">
      <div className="flex items-center justify-between px-7 mb-3">
        <h2 className="text-base font-bold" style={{ color: 'white' }}>{title}</h2>
        <div className="flex gap-1">
          <button onClick={() => scroll(-1)} className="w-7 h-7 rounded-full flex items-center justify-center text-sm" style={{ background: 'rgba(255,255,255,0.1)', color: 'white' }}>‹</button>
          <button onClick={() => scroll(1)} className="w-7 h-7 rounded-full flex items-center justify-center text-sm" style={{ background: 'rgba(255,255,255,0.1)', color: 'white' }}>›</button>
        </div>
      </div>
      <div ref={ref} className="flex gap-3 overflow-x-auto px-7 pb-2" style={{ scrollbarWidth: 'none' }}>
        {children}
      </div>
    </div>
  )
}

export function ComicCard({ comic, onOpen, onMeta, onRemove, setContextMenu }: {
  comic: Comic; onOpen: (c: Comic) => void; onMeta: () => void
  onRemove: (c: Comic) => void; setContextMenu: (v: any) => void
}) {
  const cover = getCover(comic)
  const title = comic.metadata?.seriesTitle || comic.title
  const numLabel = getNumberLabel(comic)
  const author = getAuthorLabel(comic)
  const progress = comic.pageCount > 0 ? Math.round((comic.readingProgress.currentPage / comic.pageCount) * 100) : 0

  return (
    <div className="flex-shrink-0 cursor-pointer group" style={{ width: 130 }}
      onClick={() => onOpen(comic)}
      onContextMenu={e => { e.preventDefault(); setContextMenu({ x: e.clientX, y: e.clientY, comic }) }}>
      <div className="relative rounded-lg overflow-hidden transition-transform duration-200 group-hover:scale-105"
        style={{ width: 130, height: 182, background: 'rgba(255,255,255,0.06)' }}>
        {cover ? <img src={cover} alt={title} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-4xl opacity-10">📖</div>}
        {/* 편집 버튼 */}
        <button onClick={e => { e.stopPropagation(); onMeta() }}
          className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center text-xs opacity-0 group-hover:opacity-100 transition-opacity"
          style={{ background: 'rgba(0,0,0,0.7)', color: 'white' }} title="정보 편집">✏</button>
        {numLabel && <div className="absolute bottom-1.5 left-1.5 text-[10px] px-1.5 py-0.5 rounded font-medium" style={{ background: 'rgba(0,0,0,0.75)', color: 'white' }}>{numLabel}</div>}
        {progress > 0 && <div className="absolute bottom-0 left-0 right-0" style={{ height: 2, background: 'rgba(255,255,255,0.1)' }}><div style={{ width: `${progress}%`, height: '100%', background: progress === 100 ? '#4CAF7D' : 'var(--accent)' }} /></div>}
      </div>
      <div className="mt-1.5 px-0.5">
        <div className="text-xs font-medium truncate" style={{ color: 'rgba(255,255,255,0.9)' }}>{title}</div>
        {author && <div className="text-[10px] truncate mt-0.5" style={{ color: 'rgba(255,255,255,0.4)' }}>{author}</div>}
      </div>
    </div>
  )
}

export function SeriesCard({ group, onClick, large }: { group: SeriesGroup; onClick: () => void; large?: boolean }) {
  const cover = getCover(group.coverComic)
  const w = large ? 155 : 130; const h = large ? 216 : 182
  const author = getAuthorLabel(group.coverComic)
  return (
    <div className="flex-shrink-0 cursor-pointer group" style={{ width: w }} onClick={onClick}>
      <div className="relative" style={{ width: w, height: h + 10 }}>
        {group.comics.slice(1, 3).reverse().map((c, i) => {
          const cv = getCover(c)
          return (
            <div key={c.id} className="absolute rounded-lg overflow-hidden"
              style={{ width: w - 10, height: h - 10, left: (i + 1) * 5, top: (i + 1) * 5, background: 'rgba(255,255,255,0.06)', zIndex: i }}>
              {cv && <img src={cv} alt="" className="w-full h-full object-cover opacity-60" />}
            </div>
          )
        })}
        <div className="absolute rounded-lg overflow-hidden transition-transform duration-200 group-hover:scale-105"
          style={{ width: w - 10, height: h - 10, left: 0, top: 0, background: 'rgba(255,255,255,0.06)', zIndex: 3 }}>
          {cover && <img src={cover} alt={group.title} className="w-full h-full object-cover" />}
        </div>
        <div className="absolute bottom-2.5 right-1 text-[10px] px-1.5 py-0.5 rounded font-medium z-10"
          style={{ background: 'rgba(0,0,0,0.75)', color: 'white' }}>
          {group.comics.length}{group.episodeType === 'episode' ? '화' : '권'}
        </div>
      </div>
      <div className="mt-1.5 px-0.5">
        <div className="text-xs font-medium truncate" style={{ color: 'rgba(255,255,255,0.9)' }}>{group.title}</div>
        {author && <div className="text-[10px] truncate mt-0.5" style={{ color: 'rgba(255,255,255,0.4)' }}>{author}</div>}
      </div>
    </div>
  )
}

function CtxBtn({ children, onClick, danger }: { children: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className="w-full text-left px-4 py-2 text-sm transition-colors"
      style={{ color: danger ? '#FF5F57' : 'rgba(255,255,255,0.85)' }}
      onMouseEnter={e => (e.currentTarget.style.background = danger ? 'rgba(255,95,87,0.1)' : 'rgba(255,255,255,0.08)')}
      onMouseLeave={e => (e.currentTarget.style.background = '')}>
      {children}
    </button>
  )
}
