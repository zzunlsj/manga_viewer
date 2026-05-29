import { useRef, useState, useMemo, useEffect } from 'react'
import { useViewerStore } from '../store/viewerStore'
import ThumbnailImg from './ThumbnailImg'

interface Props {
  currentPage: number
  pageCount: number
  onPageChange: (page: number) => void
  visible: boolean
}

const VIRTUAL_WINDOW = 25

// ─── 직관적인 SVG 아이콘 ──────────────────────────────────────────────────────

// 단일 페이지: 세로 직사각형 하나
const IconSinglePage = ({ active }: { active: boolean }) => (
  <svg width="14" height="17" viewBox="0 0 14 17" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="2" y="1" width="10" height="15" rx="1.5"
      stroke="currentColor" strokeWidth="1.6"
      fill={active ? 'currentColor' : 'none'} fillOpacity={active ? 0.2 : 0} />
  </svg>
)

// 두 장 보기: 세로 직사각형 두 개
const IconDoublePage = ({ active }: { active: boolean }) => (
  <svg width="20" height="17" viewBox="0 0 20 17" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="1" y="1" width="8" height="15" rx="1.5"
      stroke="currentColor" strokeWidth="1.6"
      fill={active ? 'currentColor' : 'none'} fillOpacity={active ? 0.2 : 0} />
    <rect x="11" y="1" width="8" height="15" rx="1.5"
      stroke="currentColor" strokeWidth="1.6"
      fill={active ? 'currentColor' : 'none'} fillOpacity={active ? 0.2 : 0} />
  </svg>
)

// 좌→우 읽기: 페이지 + 오른쪽 화살표 (서양 만화)
const IconLTR = ({ active }: { active: boolean }) => (
  <svg width="26" height="16" viewBox="0 0 26 16" fill="none" xmlns="http://www.w3.org/2000/svg">
    {/* 두 페이지 */}
    <rect x="1" y="1" width="7" height="14" rx="1"
      stroke="currentColor" strokeWidth="1.4"
      fill={active ? 'currentColor' : 'none'} fillOpacity={active ? 0.2 : 0} />
    <rect x="10" y="1" width="7" height="14" rx="1"
      stroke="currentColor" strokeWidth="1.4"
      fill={active ? 'currentColor' : 'none'} fillOpacity={active ? 0.2 : 0} />
    {/* 오른쪽 화살표 */}
    <path d="M19 8H25M22.5 5L25 8L22.5 11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

// 우→좌 읽기: 왼쪽 화살표 + 페이지 (일본 만화)
const IconRTL = ({ active }: { active: boolean }) => (
  <svg width="26" height="16" viewBox="0 0 26 16" fill="none" xmlns="http://www.w3.org/2000/svg">
    {/* 왼쪽 화살표 */}
    <path d="M7 8H1M3.5 5L1 8L3.5 11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    {/* 두 페이지 (오른쪽이 첫 페이지) */}
    <rect x="9" y="1" width="7" height="14" rx="1"
      stroke="currentColor" strokeWidth="1.4"
      fill={active ? 'currentColor' : 'none'} fillOpacity={active ? 0.2 : 0} />
    <rect x="18" y="1" width="7" height="14" rx="1"
      stroke="currentColor" strokeWidth="1.4"
      fill={active ? 'currentColor' : 'none'} fillOpacity={active ? 0.2 : 0} />
  </svg>
)

export default function BottomBar({ currentPage, pageCount, onPageChange, visible }: Props) {
  const {
    viewMode, setViewMode,
    direction, setDirection,
    spreadOffset, setSpreadOffset,
    fitMode, setFitMode,
    pages
  } = useViewerStore()

  const [editingPage, setEditingPage] = useState(false)
  const [pageInput, setPageInput] = useState('')
  const [thumbVisible, setThumbVisible] = useState(false)

  const containerRef = useRef<HTMLDivElement>(null)
  const thumbBarRef = useRef<HTMLDivElement>(null)
  const hideThumbTimer = useRef<ReturnType<typeof setTimeout>>()

  const thumbnailPages = Array.from({ length: Math.min(pageCount, 500) }, (_, i) => i)
  const renderRange = useMemo(() => ({
    start: Math.max(0, currentPage - VIRTUAL_WINDOW),
    end: Math.min(pageCount - 1, currentPage + VIRTUAL_WINDOW)
  }), [currentPage, pageCount])

  // 하단 영역 hover 감지 → 썸네일 표시
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const show = () => {
      clearTimeout(hideThumbTimer.current)
      setThumbVisible(true)
    }
    const hide = () => {
      hideThumbTimer.current = setTimeout(() => setThumbVisible(false), 600)
    }
    el.addEventListener('mouseenter', show)
    el.addEventListener('mousemove', show)
    el.addEventListener('mouseleave', hide)
    return () => {
      el.removeEventListener('mouseenter', show)
      el.removeEventListener('mousemove', show)
      el.removeEventListener('mouseleave', hide)
    }
  }, [])

  // 현재 페이지 썸네일 자동 스크롤
  useEffect(() => {
    if (!thumbVisible || !thumbBarRef.current) return
    const bar = thumbBarRef.current
    const thumbW = 36 + 4 // width + gap
    const target = currentPage * thumbW - bar.clientWidth / 2 + thumbW / 2
    bar.scrollTo({ left: Math.max(0, target), behavior: 'smooth' })
  }, [currentPage, thumbVisible])

  const handlePageInputSubmit = () => {
    const p = parseInt(pageInput) - 1
    if (!isNaN(p) && p >= 0 && p < pageCount) onPageChange(p)
    setEditingPage(false)
  }

  const btnStyle = (active: boolean): React.CSSProperties => ({
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    height: 28, padding: '0 8px', borderRadius: 6, cursor: 'pointer', border: 'none',
    background: active ? 'var(--accent-muted)' : 'transparent',
    color: active ? 'var(--accent)' : 'var(--text-secondary)',
    transition: 'all 0.15s',
  })

  return (
    <div
      ref={containerRef}
      className="flex-shrink-0"
      style={{
        background: 'var(--bg-surface)',
        borderTop: '1px solid var(--border-subtle)',
        backdropFilter: 'blur(12px)',
        opacity: visible ? 1 : 0,
        pointerEvents: visible ? 'all' : 'none',
        transition: 'opacity 0.2s',
      }}
    >
      {/* ─── 썸네일 바 (hover 시에만 표시) ─── */}
      <div
        style={{
          maxHeight: thumbVisible ? 64 : 0,
          overflow: 'hidden',
          transition: 'max-height 0.25s ease',
          opacity: thumbVisible ? 1 : 0,
        }}
      >
        <div
          ref={thumbBarRef}
          className="flex gap-1 overflow-x-auto px-4 pt-2 pb-1"
          style={{ scrollbarWidth: 'none' }}
        >
          {thumbnailPages.map(i => (
            <div
              key={i}
              onClick={() => onPageChange(i)}
              className="flex-shrink-0 rounded overflow-hidden cursor-pointer transition-all"
              style={{
                width: 36, height: 48,
                border: i === currentPage ? '2px solid var(--accent)' : '1px solid var(--border-subtle)',
                opacity: Math.abs(i - currentPage) > 8 ? 0.35 : 1,
                background: 'var(--bg-elevated)',
                transform: i === currentPage ? 'scale(1.05)' : 'scale(1)',
              }}
            >
              {pages[i] && i >= renderRange.start && i <= renderRange.end ? (
                <ThumbnailImg src={pages[i]} pageIndex={i} width={36} height={48} />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[8px]"
                  style={{ color: 'var(--text-tertiary)' }}>{i + 1}</div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* ─── 슬라이더 ─── */}
      <div className="px-4 pt-2" style={{ paddingBottom: 2 }}>
        <input
          type="range" min={0} max={Math.max(0, pageCount - 1)} value={currentPage}
          onChange={e => onPageChange(Number(e.target.value))}
          className="w-full"
          style={{ height: 3, accentColor: 'var(--accent)', cursor: 'pointer' }}
        />
      </div>

      {/* ─── 컨트롤 행 ─── */}
      <div className="flex items-center gap-1.5 px-4" style={{ height: 40 }}>

        {/* 단일 / 두장 페이지 */}
        <button style={btnStyle(viewMode === 'single')} onClick={() => setViewMode('single')} title="단일 페이지">
          <IconSinglePage active={viewMode === 'single'} />
        </button>
        <button style={btnStyle(viewMode === 'double')} onClick={() => setViewMode('double')} title="두 장 보기">
          <IconDoublePage active={viewMode === 'double'} />
        </button>

        <div style={{ width: 1, height: 18, background: 'var(--border-subtle)', margin: '0 2px' }} />

        {/* 읽기 방향 */}
        <button style={btnStyle(direction === 'ltr')} onClick={() => setDirection('ltr')} title="좌→우 읽기 (서양 만화)">
          <IconLTR active={direction === 'ltr'} />
        </button>
        <button style={btnStyle(direction === 'rtl')} onClick={() => setDirection('rtl')} title="우→좌 읽기 (일본 만화)">
          <IconRTL active={direction === 'rtl'} />
        </button>

        {/* 스프레드 맞추기 */}
        {viewMode === 'double' && (
          <>
            <div style={{ width: 1, height: 18, background: 'var(--border-subtle)', margin: '0 2px' }} />
            <button
              style={btnStyle(spreadOffset !== 0)}
              onClick={() => setSpreadOffset(spreadOffset === 0 ? 1 : 0)}
              title="스프레드 페이지 맞추기"
            >
              <svg width="20" height="14" viewBox="0 0 20 14" fill="none">
                <rect x="1" y="1" width="7" height="12" rx="1" stroke="currentColor" strokeWidth="1.4" />
                <rect x="12" y="1" width="7" height="12" rx="1" stroke="currentColor" strokeWidth="1.4" />
                <path d="M9 7H11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </button>
          </>
        )}

        {/* 이미지 맞춤 */}
        <div style={{ width: 1, height: 18, background: 'var(--border-subtle)', margin: '0 2px' }} />
        <select value={fitMode} onChange={e => setFitMode(e.target.value as any)}
          className="h-7 px-2 text-xs rounded-md outline-none cursor-pointer"
          style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-secondary)',
            appearance: 'none',
            WebkitAppearance: 'none',
            paddingRight: 20,
          }}>
          <option value="height" style={{ background: '#2a2a2a', color: 'rgba(255,255,255,0.85)' }}>높이맞춤</option>
          <option value="width" style={{ background: '#2a2a2a', color: 'rgba(255,255,255,0.85)' }}>폭맞춤</option>
          <option value="screen" style={{ background: '#2a2a2a', color: 'rgba(255,255,255,0.85)' }}>화면맞춤</option>
          <option value="original" style={{ background: '#2a2a2a', color: 'rgba(255,255,255,0.85)' }}>원본크기</option>
        </select>

        <div className="flex-1" />

        {/* 페이지 표시 */}
        {editingPage ? (
          <div className="flex items-center gap-1">
            <input type="number" value={pageInput}
              onChange={e => setPageInput(e.target.value)}
              onBlur={() => setEditingPage(false)}
              onKeyDown={e => { if (e.key === 'Enter') handlePageInputSubmit(); if (e.key === 'Escape') setEditingPage(false) }}
              className="w-12 h-6 text-center text-xs rounded outline-none"
              style={{ background: 'var(--bg-elevated)', border: '1px solid var(--accent)', color: 'var(--text-primary)' }}
              autoFocus min={1} max={pageCount} />
            <span className="text-xs" style={{ color: 'var(--text-tertiary)' }}>/ {pageCount}</span>
          </div>
        ) : (
          <button onClick={() => { setPageInput(String(currentPage + 1)); setEditingPage(true) }}
            className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{currentPage + 1}</span>
            {' / '}{pageCount}
          </button>
        )}

      </div>
    </div>
  )
}
