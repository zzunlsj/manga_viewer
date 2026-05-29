import { useEffect, useRef, useState } from 'react'

interface Props {
  src: string
  pageIndex: number   // 고유 캐시 키로 사용
  width: number
  height: number
}

// 캐시 키: pageIndex + 이미지 실제 데이터 일부 (다른 만화의 같은 번호 페이지 구분)
// "data:image/jpeg;base64," 접두사(23자)를 건너뛰고 실제 이미지 데이터 60자 사용
const thumbCache = new Map<string, string>()

function makeCacheKey(src: string, pageIndex: number): string {
  const fingerprint = src.slice(23, 83) // base64 데이터 일부
  return `${pageIndex}:${fingerprint}`
}

export default function ThumbnailImg({ src, pageIndex, width, height }: Props) {
  const cacheKey = src ? makeCacheKey(src, pageIndex) : ''
  const [thumb, setThumb] = useState<string>(cacheKey ? (thumbCache.get(cacheKey) || '') : '')

  useEffect(() => {
    if (!src) return
    if (thumbCache.has(cacheKey)) {
      setThumb(thumbCache.get(cacheKey)!)
      return
    }

    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      // 비율 유지 축소
      const ratio = Math.min(width / img.naturalWidth, height / img.naturalHeight)
      const sw = img.naturalWidth * ratio
      const sh = img.naturalHeight * ratio
      const dx = (width - sw) / 2
      const dy = (height - sh) / 2

      ctx.fillStyle = '#1c1c1c'
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(img, dx, dy, sw, sh)

      const dataUrl = canvas.toDataURL('image/jpeg', 0.45)
      thumbCache.set(cacheKey, dataUrl)
      setThumb(dataUrl)
    }
    img.src = src
  }, [src, pageIndex, width, height, cacheKey])

  if (!thumb) {
    return (
      <div style={{
        width, height,
        background: 'var(--bg-elevated)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 8, color: 'var(--text-tertiary)'
      }}>
        {pageIndex + 1}
      </div>
    )
  }

  return (
    <img
      src={thumb}
      alt={`p${pageIndex + 1}`}
      style={{ width, height, objectFit: 'cover', display: 'block' }}
      draggable={false}
    />
  )
}
