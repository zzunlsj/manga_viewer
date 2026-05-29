import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAppStore, Comic } from '../store/appStore'
import { useViewerStore } from '../store/viewerStore'
import { getCover, getNumberLabel, getProgress, groupBySeries } from '../utils/comicUtils'
import { ComicCard, SeriesCard } from './Library'
import MetadataModal from '../components/MetadataModal'

export default function AuthorPage() {
  const { name } = useParams<{ name: string }>()
  const navigate = useNavigate()
  const { comics, setCurrentComic, removeComic } = useAppStore()
  const { reset, setDirection } = useViewerStore()

  const [metadataComic, setMetadataComic] = useState<Comic | null>(null)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; comic: Comic } | null>(null)

  const author = decodeURIComponent(name || '')

  const authorComics = useMemo(() =>
    comics.filter(c => {
      const m = c.metadata as any
      return m && (m.writer === author || m.artist === author || m.originator === author)
    }),
    [comics, author]
  )

  const { groups, standalone } = useMemo(() => groupBySeries(authorComics), [authorComics])

  const openComic = (comic: Comic) => {
    reset(); setCurrentComic(comic); setDirection(comic.readingConfig.direction)
    navigate(`/viewer/${comic.id}`)
  }
  const openSeries = (key: string) => navigate(`/series/${encodeURIComponent(key)}`)

  const handleRemove = async (comic: Comic) => {
    removeComic(comic.id)
    await window.api.removeComic(comic.id)
    setContextMenu(null)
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
      {/* 헤더 */}
      <div className="flex items-center gap-4 px-7 py-5 flex-shrink-0">
        <button onClick={() => navigate('/')}
          className="text-sm transition-all" style={{ color: 'rgba(255,255,255,0.6)' }}
          onMouseEnter={e => (e.currentTarget.style.color = 'white')}
          onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.6)')}>
          ← 뒤로
        </button>
        <div>
          <div className="text-xl font-bold" style={{ color: 'white' }}>{author}</div>
          <div className="text-sm mt-0.5" style={{ color: 'rgba(255,255,255,0.4)' }}>{authorComics.length}작품</div>
        </div>
      </div>

      {/* 작품 목록 */}
      <div className="flex-1 overflow-y-auto px-7 pb-16" style={{ scrollbarWidth: 'none' }}>
        {/* 시리즈 */}
        {groups.length > 0 && (
          <>
            <h3 className="text-sm font-semibold mb-4" style={{ color: 'rgba(255,255,255,0.5)' }}>시리즈</h3>
            <div className="grid gap-5 mb-10" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
              {groups.map(g => (
                <SeriesCard key={g.key} group={g} onClick={() => openSeries(g.key)} large />
              ))}
            </div>
          </>
        )}

        {/* 단독 */}
        {standalone.length > 0 && (
          <>
            <h3 className="text-sm font-semibold mb-4" style={{ color: 'rgba(255,255,255,0.5)' }}>
              {groups.length > 0 ? '단독 작품' : '작품 목록'}
            </h3>
            <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))' }}>
              {standalone.map(c => (
                <ComicCard key={c.id} comic={c} onOpen={openComic}
                  onMeta={() => setMetadataComic(c)}
                  onRemove={handleRemove}
                  setContextMenu={v => setContextMenu(v || null)} />
              ))}
            </div>
          </>
        )}

        {authorComics.length === 0 && (
          <div className="text-center py-24 text-sm" style={{ color: 'rgba(255,255,255,0.4)' }}>작품을 찾을 수 없어요</div>
        )}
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
