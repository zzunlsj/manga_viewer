import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAppStore, Comic } from '../store/appStore'
import { useViewerStore } from '../store/viewerStore'
import { getCover, getNumberLabel, getProgress, getSortNumberFull, getSeriesKey, getAuthorLabel } from '../utils/comicUtils'
import MetadataModal from '../components/MetadataModal'

export default function SeriesDetail() {
  const { key } = useParams<{ key: string }>()
  const navigate = useNavigate()
  const { comics, setCurrentComic, removeComic } = useAppStore()
  const { reset, setDirection } = useViewerStore()

  const [metadataComic, setMetadataComic] = useState<Comic | null>(null)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; comic: Comic } | null>(null)

  const seriesKey = decodeURIComponent(key || '')

  const seriesComics = useMemo(() =>
    comics
      .filter(c => getSeriesKey(c) === seriesKey)
      .sort((a, b) => getSortNumberFull(a) - getSortNumberFull(b)),
    [comics, seriesKey]
  )

  if (seriesComics.length === 0) {
    return (
      <div className="flex items-center justify-center h-full" style={{ background: '#0a0a0a' }}>
        <div className="text-center">
          <div className="text-lg" style={{ color: 'rgba(255,255,255,0.4)' }}>시리즈를 찾을 수 없어요</div>
          <button onClick={() => navigate('/')} className="mt-4 text-sm" style={{ color: 'var(--accent)' }}>← 홈으로</button>
        </div>
      </div>
    )
  }

  const firstComic = seriesComics[0]
  const meta = firstComic.metadata
  const episodeType = meta?.episodeType || 'volume'
  const unitLabel = episodeType === 'episode' ? '화' : '권'

  const openComic = (comic: Comic) => {
    reset(); setCurrentComic(comic); setDirection(comic.readingConfig.direction)
    navigate(`/viewer/${comic.id}`)
  }

  const handleRemove = async (comic: Comic) => {
    removeComic(comic.id)
    await window.api.removeComic(comic.id)
    setContextMenu(null)
    // 시리즈에 남은 책이 없으면 홈으로 이동
    const remaining = comics.filter(c => getSeriesKey(c) === seriesKey && c.id !== comic.id)
    if (remaining.length === 0) navigate('/')
  }

  const handleMetadataSave = (comicId: string, metadata: any) => {
    const comic = comics.find(c => c.id === comicId)
    if (!comic) return
    const updated = { ...comic, metadata, seriesKey: metadata.seriesTitle }
    useAppStore.getState().addComic(updated)
    window.api.saveComic(updated)
    window.api.saveMetadata(comicId, metadata)
  }

  return (
    <div className="flex flex-col h-full" style={{ background: '#0a0a0a' }}>
      {/* 히어로 헤더 */}
      <div className="relative flex-shrink-0" style={{ height: 260 }}>
        {getCover(firstComic) && (
          <>
            <img src={getCover(firstComic)} alt="" className="absolute inset-0 w-full h-full object-cover"
              style={{ filter: 'blur(40px) brightness(0.3)', transform: 'scale(1.1)' }} />
            <div className="absolute inset-0" style={{ background: 'linear-gradient(to bottom, transparent 40%, #0a0a0a)' }} />
          </>
        )}
        <div className="absolute inset-0 flex items-end px-8 pb-7">
          <div className="rounded-xl overflow-hidden shadow-2xl flex-shrink-0"
            style={{ width: 110, height: 154, background: 'rgba(255,255,255,0.05)' }}>
            {getCover(firstComic) && <img src={getCover(firstComic)} alt="" className="w-full h-full object-cover" />}
          </div>
          <div className="ml-5">
            <div className="text-xl font-bold" style={{ color: 'white' }}>{seriesKey}</div>
            {getAuthorLabel(firstComic) && (
              <div className="text-sm mt-1" style={{ color: 'rgba(255,255,255,0.6)' }}>✍️ {getAuthorLabel(firstComic)}</div>
            )}
            <div className="text-sm mt-1" style={{ color: 'rgba(255,255,255,0.5)' }}>
              총 {seriesComics.length}{unitLabel} 보유
            </div>
          </div>
        </div>
        <button onClick={() => navigate('/')}
          className="absolute top-4 left-4 text-sm transition-all"
          style={{ color: 'rgba(255,255,255,0.7)' }}
          onMouseEnter={e => (e.currentTarget.style.color = 'white')}
          onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.7)')}>
          ← 뒤로
        </button>
      </div>

      {/* 책장 */}
      <div className="flex-1 overflow-y-auto px-8 py-5" style={{ scrollbarWidth: 'none' }}>
        <h3 className="text-sm font-semibold mb-4" style={{ color: 'rgba(255,255,255,0.5)' }}>
          {unitLabel}별 목록
        </h3>
        <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))' }}>
          {seriesComics.map(comic => {
            const progress = getProgress(comic)
            const cover = getCover(comic)
            const numLabel = getNumberLabel(comic)
            return (
              <div key={comic.id} className="cursor-pointer group"
                onClick={() => openComic(comic)}
                onContextMenu={e => { e.preventDefault(); setContextMenu({ x: e.clientX, y: e.clientY, comic }) }}>
                <div className="relative rounded-xl overflow-hidden transition-all duration-200 group-hover:scale-105"
                  style={{ width: '100%', aspectRatio: '2/3', background: 'rgba(255,255,255,0.06)' }}>
                  {cover ? <img src={cover} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-4xl opacity-10">📖</div>}
                  {/* 편집 버튼 */}
                  <button onClick={e => { e.stopPropagation(); setMetadataComic(comic) }}
                    className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center text-xs opacity-0 group-hover:opacity-100 transition-opacity"
                    style={{ background: 'rgba(0,0,0,0.7)', color: 'white' }}>✏</button>
                  {progress > 0 && (
                    <div className="absolute bottom-0 left-0 right-0" style={{ height: 2, background: 'rgba(255,255,255,0.1)' }}>
                      <div style={{ width: `${progress}%`, height: '100%', background: progress === 100 ? '#4CAF7D' : 'var(--accent)' }} />
                    </div>
                  )}
                  {progress === 100 && (
                    <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full flex items-center justify-center text-xs"
                      style={{ background: '#4CAF7D', color: 'white' }}>✓</div>
                  )}
                </div>
                <div className="mt-1.5 px-0.5">
                  <div className="text-xs font-bold" style={{ color: 'rgba(255,255,255,0.9)' }}>{numLabel || '단편'}</div>
                  {progress > 0 && progress < 100 && (
                    <div className="text-[10px] mt-0.5" style={{ color: 'rgba(74,158,255,0.8)' }}>{progress}% 읽음</div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* 모달 */}
      {metadataComic && (
        <MetadataModal comic={metadataComic} onClose={() => setMetadataComic(null)} onSave={handleMetadataSave} />
      )}

      {/* 우클릭 컨텍스트 메뉴 */}
      {contextMenu && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setContextMenu(null)} />
          <div className="fixed z-50 py-1 rounded-xl shadow-2xl overflow-hidden"
            style={{ left: contextMenu.x, top: contextMenu.y, background: '#2a2a2a', border: '1px solid rgba(255,255,255,0.1)', minWidth: 160 }}>
            <CtxBtn onClick={() => { openComic(contextMenu.comic); setContextMenu(null) }}>📖 열기</CtxBtn>
            <CtxBtn onClick={() => { setMetadataComic(contextMenu.comic); setContextMenu(null) }}>✏️ 정보 편집</CtxBtn>
            <div style={{ height: 1, background: 'rgba(255,255,255,0.08)', margin: '4px 0' }} />
            <CtxBtn onClick={() => handleRemove(contextMenu.comic)} danger>🗑️ 삭제</CtxBtn>
          </div>
        </>
      )}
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
