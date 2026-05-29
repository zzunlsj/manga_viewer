import { useState, useRef } from 'react'
import { Comic, ComicMetadataInfo } from '../store/appStore'
import { useAppStore } from '../store/appStore'
import { parseFilename } from '../utils/comicUtils'

interface Props {
  comic: Comic
  onClose: () => void
  onSave: (comicId: string, metadata: ComicMetadataInfo) => void
}

export default function MetadataModal({ comic, onClose, onSave }: Props) {
  const { comics } = useAppStore()
  const filename = comic.filePath?.split(/[\\/]/).pop() || comic.title
  const parsed = parseFilename(filename)
  const existing = comic.metadata

  const existingSeries = [...new Set(
    comics.map(c => c.metadata?.seriesTitle || c.seriesKey || '').filter(Boolean)
  )].sort((a, b) => a.localeCompare(b, 'ko'))

  const [seriesTitle, setSeriesTitle] = useState(existing?.seriesTitle || parsed.seriesTitle || comic.title)
  const [number, setNumber] = useState(String(existing?.number ?? parsed.number ?? ''))
  const [episodeType, setEpisodeType] = useState<'volume' | 'episode'>(existing?.episodeType || parsed.episodeType)
  const [writer, setWriter] = useState(existing?.writer || '')
  const [artist, setArtist] = useState(existing?.artist || '')
  const [originator, setOriginator] = useState(existing?.originator || '')
  const [publishedAt, setPublishedAt] = useState(existing?.publishedAt || '')
  const [customCover, setCustomCover] = useState(existing?.customCover || '')
  const [showSeriesList, setShowSeriesList] = useState(false)
  // 동일 여부 플래그
  const [sameAll, setSameAll] = useState(writer === artist && artist === originator && writer !== '')
  const coverInputRef = useRef<HTMLInputElement>(null)
  const coverPreview = customCover || comic.coverImage

  const handleSameAll = () => {
    if (!sameAll) {
      setArtist(writer); setOriginator(writer); setSameAll(true)
    } else {
      setSameAll(false)
    }
  }
  const handleWriterChange = (v: string) => {
    setWriter(v)
    if (sameAll) { setArtist(v); setOriginator(v) }
  }

  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return
    const reader = new FileReader()
    reader.onload = ev => setCustomCover(ev.target?.result as string)
    reader.readAsDataURL(file)
  }

  const handleSave = async () => {
    const metadata: ComicMetadataInfo = {
      seriesTitle: seriesTitle.trim() || comic.title,
      number: number ? parseInt(number) : undefined,
      episodeType,
      writer: writer.trim() || undefined,
      artist: artist.trim() || undefined,
      originator: originator.trim() || undefined,
      publishedAt: publishedAt || undefined,
      customCover: customCover || undefined,
      updatedAt: new Date().toISOString(),
    }
    await window.api.saveMetadata(comic.id, metadata)
    onSave(comic.id, metadata)
    onClose()
  }

  const inputStyle: React.CSSProperties = {
    width: '100%', height: 32, padding: '0 10px', fontSize: 12, borderRadius: 8, outline: 'none',
    background: 'var(--bg-base)', border: '1px solid var(--border-default)', color: 'var(--text-primary)'
  }
  const labelStyle: React.CSSProperties = { fontSize: 10, color: 'var(--text-tertiary)', marginBottom: 4, display: 'block' }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: 'rgba(0,0,0,0.75)' }} onClick={onClose}>
      <div className="panel flex gap-4 p-5"
        style={{ width: 580, maxHeight: '92vh', overflow: 'auto' }}
        onClick={e => e.stopPropagation()}>

        {/* 표지 */}
        <div className="flex flex-col gap-2 flex-shrink-0">
          <div className="rounded-xl overflow-hidden cursor-pointer group relative"
            style={{ width: 100, height: 140, background: 'var(--bg-elevated)' }}
            onClick={() => coverInputRef.current?.click()}>
            {coverPreview
              ? <img src={coverPreview} alt="" className="w-full h-full object-cover" />
              : <div className="w-full h-full flex items-center justify-center text-3xl opacity-20">📖</div>}
            <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
              style={{ background: 'rgba(0,0,0,0.55)', fontSize: 10, color: 'white', textAlign: 'center' }}>
              클릭해서<br />변경
            </div>
          </div>
          <input ref={coverInputRef} type="file" accept="image/*" className="hidden" onChange={handleCoverUpload} />
          <button onClick={() => setCustomCover('')}
            className="text-[10px] text-center" style={{ color: 'var(--text-tertiary)' }}>
            첫 페이지로
          </button>
        </div>

        {/* 폼 */}
        <div className="flex-1 flex flex-col gap-3 min-w-0">
          <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>정보 입력</div>
          <div className="text-[10px] truncate" style={{ color: 'var(--text-tertiary)' }}>📄 {filename}</div>

          {/* 시리즈 제목 */}
          <div>
            <label style={labelStyle}>시리즈 제목 * <span style={{ fontWeight: 400 }}>· 그룹핑 기준</span></label>
            <div className="relative">
              <input type="text" value={seriesTitle} onChange={e => setSeriesTitle(e.target.value)}
                onFocus={() => setShowSeriesList(true)}
                onBlur={() => setTimeout(() => setShowSeriesList(false), 150)}
                placeholder="예) 도로로, 게타 로보" style={{ ...inputStyle, paddingRight: 28 }} />
              <button onClick={() => setShowSeriesList(!showSeriesList)}
                style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', fontSize: 10, color: 'var(--text-tertiary)' }}>▼</button>
              {showSeriesList && existingSeries.length > 0 && (
                <div className="absolute top-full left-0 right-0 z-50 rounded-lg mt-1 overflow-hidden shadow-xl max-h-40 overflow-y-auto"
                  style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-default)' }}>
                  {existingSeries
                    .filter(s => !seriesTitle || s.toLowerCase().includes(seriesTitle.toLowerCase()))
                    .map(s => (
                      <button key={s} onMouseDown={() => setSeriesTitle(s)}
                        className="w-full text-left px-3 py-1.5 text-xs transition-colors"
                        style={{ color: 'var(--text-secondary)' }}
                        onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-overlay)')}
                        onMouseLeave={e => (e.currentTarget.style.background = '')}>
                        {s}
                      </button>
                    ))}
                </div>
              )}
            </div>
          </div>

          {/* 번호 + 단위 + 년월 */}
          <div className="flex gap-2">
            <div style={{ width: 72 }}>
              <label style={labelStyle}>번호</label>
              <input type="number" value={number} onChange={e => setNumber(e.target.value)}
                placeholder="1" min={1} style={{ ...inputStyle, textAlign: 'center' }} />
            </div>
            <div style={{ width: 80 }}>
              <label style={labelStyle}>단위</label>
              <div className="flex rounded-lg overflow-hidden" style={{ border: '1px solid var(--border-default)', height: 32 }}>
                {(['volume', 'episode'] as const).map(t => (
                  <button key={t} onClick={() => setEpisodeType(t)}
                    className="flex-1 text-xs transition-all"
                    style={{ background: episodeType === t ? 'var(--accent)' : 'var(--bg-base)', color: episodeType === t ? 'white' : 'var(--text-secondary)' }}>
                    {t === 'volume' ? '권' : '화'}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex-1">
              <label style={labelStyle}>발행 년월</label>
              <input type="month" value={publishedAt} onChange={e => setPublishedAt(e.target.value)} style={inputStyle} />
            </div>
          </div>

          {/* 글 / 그림 / 원작 */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label style={{ ...labelStyle, marginBottom: 0 }}>작가</label>
              <button onClick={handleSameAll}
                className="text-[10px] px-2 py-0.5 rounded transition-all"
                style={{
                  background: sameAll ? 'var(--accent-muted)' : 'transparent',
                  color: sameAll ? 'var(--accent)' : 'var(--text-tertiary)',
                  border: '1px solid', borderColor: sameAll ? 'var(--accent)' : 'var(--border-subtle)'
                }}>
                글=그림=원작
              </button>
            </div>
            <div className="flex gap-2">
              <div className="flex-1">
                <label style={labelStyle}>글 (스토리)</label>
                <input type="text" value={writer} onChange={e => handleWriterChange(e.target.value)}
                  placeholder="스토리 작가" style={inputStyle} />
              </div>
              <div className="flex-1">
                <label style={labelStyle}>그림 (작화)</label>
                <input type="text" value={artist} onChange={e => setArtist(e.target.value)}
                  placeholder="작화 작가" style={{ ...inputStyle, opacity: sameAll ? 0.5 : 1 }}
                  disabled={sameAll} />
              </div>
              <div className="flex-1">
                <label style={labelStyle}>원작</label>
                <input type="text" value={originator} onChange={e => setOriginator(e.target.value)}
                  placeholder="원작자" style={{ ...inputStyle, opacity: sameAll ? 0.5 : 1 }}
                  disabled={sameAll} />
              </div>
            </div>
          </div>

          {/* 안내 */}
          <div className="rounded-lg p-2.5" style={{ background: 'var(--bg-base)', border: '1px solid var(--border-subtle)' }}>
            <div className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
              💡 <strong style={{ color: 'var(--text-secondary)' }}>시리즈 제목</strong>이 같으면 자동으로 묶여요.
              드롭다운에서 기존 시리즈를 선택하면 해당 시리즈에 합쳐집니다.
            </div>
          </div>

          {/* 버튼 */}
          <div className="flex gap-2 pt-1">
            <button onClick={onClose} className="toolbar-btn-default flex-1" style={{ height: 36 }}>취소</button>
            <button onClick={handleSave} disabled={!seriesTitle.trim()}
              className="toolbar-btn-active flex-1"
              style={{ height: 36, opacity: seriesTitle.trim() ? 1 : 0.4 }}>저장</button>
          </div>
        </div>
      </div>
    </div>
  )
}
