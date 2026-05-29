import * as pdfjsLib from 'pdfjs-dist'

let initialized = false

function ensureInit() {
  if (initialized) return
  // Vite의 ?url 없이도 electron-vite 환경에서 동작하도록 설정
  try {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).href
  } catch {
    // fallback: 상대 경로
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdfjs-dist/build/pdf.worker.min.mjs'
  }
  initialized = true
}

// 열린 PDF 문서 캐시 (데이터 URL → 문서 객체)
const docCache = new Map<string, pdfjsLib.PDFDocumentProxy>()

export async function loadPdfDocument(dataUrl: string): Promise<pdfjsLib.PDFDocumentProxy> {
  ensureInit()
  const cached = docCache.get(dataUrl)
  if (cached) return cached

  const loadingTask = pdfjsLib.getDocument(dataUrl)
  const doc = await loadingTask.promise
  docCache.set(dataUrl, doc)
  return doc
}

export function clearPdfDocumentCache(dataUrl?: string) {
  if (dataUrl) {
    const doc = docCache.get(dataUrl)
    if (doc) { doc.destroy(); docCache.delete(dataUrl) }
  } else {
    docCache.forEach(doc => doc.destroy())
    docCache.clear()
  }
}

/**
 * PDF의 특정 페이지(0-indexed)를 JPEG base64로 렌더링해 반환
 */
export async function renderPdfPage(
  doc: pdfjsLib.PDFDocumentProxy,
  pageIndex: number,
  scale = 2.0
): Promise<string> {
  if (pageIndex < 0 || pageIndex >= doc.numPages) return ''
  const page = await doc.getPage(pageIndex + 1) // PDF는 1-indexed
  const viewport = page.getViewport({ scale })

  const canvas = document.createElement('canvas')
  canvas.width = Math.floor(viewport.width)
  canvas.height = Math.floor(viewport.height)

  const ctx = canvas.getContext('2d')!
  await page.render({ canvasContext: ctx, viewport }).promise
  page.cleanup()

  return canvas.toDataURL('image/jpeg', 0.85)
}
