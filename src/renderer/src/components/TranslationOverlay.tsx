import { useEffect, useRef, useState, useMemo } from 'react'
import { useViewerStore } from '../store/viewerStore'
import { useAppStore } from '../store/appStore'
import { BubbleTranslation } from '../types'

interface Props { pageIndex: number; imageSrc: string }

const FONT = "'Malgun Gothic', 'Noto Sans KR', sans-serif"

// 가독성 설정 — 라인/블록별 반투명 흰 배경 (설정으로 조절 가능)
const LINE_BG   = 'rgba(255,255,255,0.88)'  // 각 텍스트 줄/블록 배경
const TEXT_COLOR = '#111'
// halo는 배경이 없는 곳(패딩 영역)에서의 안전망
const HALO = '0 0 2px #fff, 0 0 4px #fff'

// ─── canvas 줄바꿈 ────────────────────────────────────────────────────────────
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const ch of [...text]) {
    if (ctx.measureText(line + ch).width > maxW && line) { lines.push(line); line = ch }
    else line += ch
  }
  if (line) lines.push(line)
  return lines
}

// ─── 가로 폰트 크기 ─────────────────────────────────────────────────────────
function fitFontH(text: string, innerW: number, innerH: number, base: number) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  const LH = 1.3
  const maxSize = Math.min(Math.round(base * 1.8), 26)
  for (let s = maxSize; s >= 6; s -= 0.5) {
    ctx.font = `900 ${s}px ${FONT}`
    const lines = wrapText(ctx, text, innerW)
    if (lines.length * s * LH <= innerH) return { fontSize: s, lines }
  }
  const ctx2 = canvas.getContext('2d')!
  ctx2.font = `900 6px ${FONT}`
  return { fontSize: 6, lines: wrapText(ctx2, text, innerW) }
}

// ─── 세로 폰트 크기 ─────────────────────────────────────────────────────────
function fitFontV(charCount: number, innerW: number, innerH: number, base: number): number {
  const CHAR_H = 1.1
  const COL_W  = 1.35
  const maxSize = Math.min(Math.round(base * 1.8), 26)
  for (let s = maxSize; s >= 6; s -= 0.5) {
    const charsPerCol = Math.max(1, Math.floor(innerH / (s * CHAR_H)))
    const numCols     = Math.ceil(charCount / charsPerCol)
    if (numCols * s * COL_W <= innerW) return s
  }
  return 6
}

// ─── 단일 버블 오버레이 ───────────────────────────────────────────────────────
function BubbleOverlay({
  bubble, refW, refH, containerW, containerH,
  baseFontSize, showOriginalText,
}: {
  bubble: BubbleTranslation
  refW: number; refH: number
  containerW: number; containerH: number
  baseFontSize: number
  showOriginalText: boolean
}) {
  // ── 버블 경계 → 화면 픽셀 변환 ───────────────────────────────────────────
  // detectBubbleBounds 후엔 항상 픽셀 좌표로 저장됨
  const bX = (bubble.x / refW) * containerW
  const bY = (bubble.y / refH) * containerH
  const bW = (bubble.width  / refW) * containerW
  const bH = (bubble.height / refH) * containerH
  if (bW < 6 || bH < 6) return null

  // ── 내부 패딩 (버블 경계선·여백 제외) ────────────────────────────────────
  // bubble detector가 이미 흰 영역 경계를 반환하므로 작은 패딩만 사용
  const PAD = 6  // px 단위 고정 패딩
  const innerX = bX + PAD
  const innerY = bY + PAD
  const innerW = Math.max(4, bW - PAD * 2)
  const innerH = Math.max(4, bH - PAD * 2)

  // ── 세로/가로 판별 ────────────────────────────────────────────────────────
  const isVertical = bubble.textDirection === 'vertical'
                  || (!bubble.textDirection && bH > bW * 1.1)

  // ── 세로쓰기 ─────────────────────────────────────────────────────────────
  if (isVertical) {
    const charCount = [...bubble.translated].length
    const fontSize = useMemo(
      () => fitFontV(charCount, innerW, innerH, baseFontSize),
      [charCount, innerW, innerH, baseFontSize]
    )
    return (
      <div style={{
        position: 'absolute',
        left: innerX, top: innerY,
        width: innerW, height: innerH,
        pointerEvents: 'none',
        overflow: 'hidden',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'flex-start',
      }}>
        {/* 세로쓰기: 텍스트 블록 전체에 반투명 흰 배경 */}
        <div style={{
          writingMode: 'vertical-rl',
          textOrientation: 'mixed',
          fontSize,
          fontFamily: FONT,
          fontWeight: 900,
          color: TEXT_COLOR,
          lineHeight: 1.35,
          wordBreak: 'break-all',
          maxWidth: innerW,
          maxHeight: innerH,
          overflow: 'hidden',
          letterSpacing: '0.05em',
          backgroundColor: LINE_BG,
          borderRadius: 4,
          padding: '2px 3px',
        }}>
          {bubble.translated}
          {showOriginalText && bubble.original && (
            <span style={{ fontSize: Math.max(6, fontSize * 0.7), color: '#555', opacity: 0.8 }}>
              {' '}({bubble.original})
            </span>
          )}
        </div>
      </div>
    )
  }

  // ── 가로쓰기 ─────────────────────────────────────────────────────────────
  const { fontSize, lines } = useMemo(
    () => fitFontH(bubble.translated, innerW, innerH, baseFontSize),
    [bubble.translated, innerW, innerH, baseFontSize]
  )
  const LH = 1.3
  const totalH = lines.length * fontSize * LH
  const topOffset = Math.max(0, (innerH - totalH) / 2)

  return (
    <div style={{
      position: 'absolute',
      left: innerX, top: innerY,
      width: innerW, height: innerH,
      pointerEvents: 'none',
      overflow: 'hidden',
    }}>
      <div style={{ position: 'absolute', top: topOffset, left: 0, width: '100%',
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
        {lines.map((line, i) => (
          /* 가로쓰기: 줄마다 반투명 흰 배경 필 — 명확한 자막 스타일 */
          <div key={i} style={{
            display: 'inline-block',
            fontSize, lineHeight: LH,
            fontFamily: FONT, fontWeight: 900,
            color: TEXT_COLOR,
            backgroundColor: LINE_BG,
            borderRadius: 3,
            padding: '0 4px',
            textAlign: 'center',
            whiteSpace: 'nowrap',
            letterSpacing: '-0.2px',
            textShadow: HALO,
          }}>
            {line}
          </div>
        ))}
        {showOriginalText && bubble.original && (
          <div style={{
            display: 'inline-block',
            fontSize: Math.max(6, fontSize * 0.7), lineHeight: 1.2,
            fontFamily: FONT, color: '#444',
            backgroundColor: 'rgba(255,255,255,0.70)',
            borderRadius: 2,
            padding: '0 3px',
            textAlign: 'center', marginTop: 1,
            wordBreak: 'break-all',
          }}>
            {bubble.original}
          </div>
        )}
      </div>
    </div>
  )
}

// ─── 메인 ─────────────────────────────────────────────────────────────────────
export default function TranslationOverlay({ pageIndex, imageSrc }: Props) {
  const { translationEnabled, showOriginal, peekOriginal, translationCache } = useViewerStore()
  const { settings } = useAppStore()
  const containerRef = useRef<HTMLDivElement>(null)
  const [containerSize, setContainerSize] = useState<{ w: number; h: number } | null>(null)
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null)

  const cached = translationCache[pageIndex]
  const bubbles: BubbleTranslation[] = cached?.bubbles || []

  useEffect(() => {
    if (!imageSrc) return
    const img = new Image()
    img.onload = () => setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight })
    img.src = imageSrc
  }, [imageSrc])

  useEffect(() => {
    const el = containerRef.current; if (!el) return
    const ro = new ResizeObserver(entries => {
      const e = entries[0]
      if (e) setContainerSize({ w: e.contentRect.width, h: e.contentRect.height })
    })
    ro.observe(el)
    const rect = el.getBoundingClientRect()
    if (rect.width > 0) setContainerSize({ w: rect.width, h: rect.height })
    return () => ro.disconnect()
  }, [])

  // 항상 픽셀 단위 (detectBubbleBounds가 보정 후 저장)
  const refW = (cached?.imageWidth  > 0 ? cached.imageWidth  : naturalSize?.w) ?? 0
  const refH = (cached?.imageHeight > 0 ? cached.imageHeight : naturalSize?.h) ?? 0
  const baseFontSize   = settings.translationFontSize ?? 13
  const showOriginalText = settings.showOriginalText ?? false

  // Space 홀드 또는 원문 보기 모드 → 오버레이 숨김
  const hideAll = !translationEnabled || showOriginal || peekOriginal

  if (hideAll || bubbles.length === 0 || refW === 0 || refH === 0)
    return <div ref={containerRef} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} />

  return (
    <div ref={containerRef} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible' }}>
      {containerSize && containerSize.w > 0 && bubbles.map((bubble, i) => (
        <BubbleOverlay
          key={i} bubble={bubble}
          refW={refW} refH={refH}
          containerW={containerSize.w} containerH={containerSize.h}
          baseFontSize={baseFontSize}
          showOriginalText={showOriginalText}
        />
      ))}
    </div>
  )
}
