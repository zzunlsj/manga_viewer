import { useRef } from 'react'
import { useViewerStore } from '../store/viewerStore'
import TranslationOverlay from './TranslationOverlay'

interface Props {
  onNext: () => void
  onPrev: () => void
  onPageClick: (x: number, y: number, width: number) => void
}

export default function PageView({ onNext, onPrev, onPageClick }: Props) {
  const {
    currentPage, pages, viewMode, direction, spreadOffset,
    fitMode, pageLoading
  } = useViewerStore()
  const containerRef = useRef<HTMLDivElement>(null)
  // original 모드에서는 스크롤 허용, 그 외는 hidden
  const overflowClass = fitMode === 'original' ? 'overflow-auto' : 'overflow-hidden'

  const fitStyle: React.CSSProperties = ({
    height: { maxHeight: '100%', maxWidth: 'none', objectFit: 'contain' },
    width:  { maxWidth: '100%', maxHeight: 'none', objectFit: 'contain' },
    screen: { maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' },
    original: { maxHeight: 'none', maxWidth: 'none', objectFit: 'none' }
  } as any)[fitMode]

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return
    const rect = containerRef.current.getBoundingClientRect()
    onPageClick(e.clientX - rect.left, e.clientY - rect.top, rect.width)
  }

  const getDoublePages = (): [number, number] => {
    if (currentPage === 0) return [0, -1]
    const adjusted = currentPage + spreadOffset
    if (adjusted % 2 === 1) {
      return direction === 'rtl' ? [adjusted + 1, adjusted] : [adjusted, adjusted + 1]
    } else {
      return direction === 'rtl' ? [adjusted, adjusted - 1] : [adjusted - 1, adjusted]
    }
  }

  const renderPage = (pageIdx: number, key: string) => {
    if (pageIdx < 0) return null
    const src = pages[pageIdx]
    const isLoading = pageLoading[pageIdx]

    return (
      <div key={key} className="relative flex-shrink-0" style={{ height: '100%' }}>
        {isLoading || !src ? (
          <div
            className="flex items-center justify-center"
            style={{ ...fitStyle, height: '100%', width: viewMode === 'double' ? '50vw' : '100%', background: 'var(--bg-elevated)' }}
          >
            <div className="text-4xl opacity-20 animate-pulse">📄</div>
          </div>
        ) : (
          // 오버레이가 이미지 픽셀에 정확히 맞도록 inline-block + relative
          // inline-block: 이미지 실제 렌더 크기에 딱 맞게 컨테이너 축소
          // position: relative: 자식 absolute 오버레이의 기준점
          <div style={{
            position: 'relative',
            display: 'inline-block',
            lineHeight: 0,   // inline-block 하단 여백 제거
            height: '100%',
          }}>
            <img
              src={src}
              alt={`페이지 ${pageIdx + 1}`}
              style={{ ...fitStyle, height: '100%', display: 'block', verticalAlign: 'top' }}
              draggable={false}
            />
            <TranslationOverlay pageIndex={pageIdx} imageSrc={src} />
          </div>
        )}
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      className={`flex-1 flex items-center justify-center ${overflowClass} cursor-pointer relative`}
      style={{ background: 'var(--bg-base)' }}
      onClick={handleClick}
    >
      {viewMode === 'single' ? (
        renderPage(currentPage, 'single')
      ) : (
        <div className="flex items-center justify-center h-full gap-0.5">
          {(() => {
            const [left, right] = getDoublePages()
            return (
              <>
                {renderPage(left, 'left')}
                {right >= 0 && renderPage(right, 'right')}
              </>
            )
          })()}
        </div>
      )}
      <div className="absolute left-0 top-0 h-full w-1/4 opacity-0 hover:opacity-100 transition-opacity flex items-center justify-start pl-4 pointer-events-none">
        <div className="text-2xl opacity-30" style={{ color: 'var(--text-primary)' }}>‹</div>
      </div>
      <div className="absolute right-0 top-0 h-full w-1/4 opacity-0 hover:opacity-100 transition-opacity flex items-center justify-end pr-4 pointer-events-none">
        <div className="text-2xl opacity-30" style={{ color: 'var(--text-primary)' }}>›</div>
      </div>
    </div>
  )
}
