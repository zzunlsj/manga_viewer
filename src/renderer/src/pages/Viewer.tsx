import { useEffect, useCallback, useRef } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAppStore } from '../store/appStore'
import { useViewerStore } from '../store/viewerStore'
import ViewerToolbar from '../components/ViewerToolbar'
import PageView from '../components/PageView'
import BottomBar from '../components/BottomBar'
import SettingsPanel from '../components/SettingsPanel'
import { PageTranslation } from '../types'
import { loadPdfDocument, renderPdfPage, clearPdfDocumentCache } from '../utils/pdfRenderer'
import { correctBubblePositions, getImageNaturalSize } from '../utils/bubbleDetector'

export default function Viewer() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { comics, currentComic, setCurrentComic, settings } = useAppStore()
  const {
    currentPage, setCurrentPage, pageCount, setPageCount,
    pages, setPages, viewMode, direction, spreadOffset,
    translationEnabled, setTranslationEnabled,
    setTranslationCache, clearTranslationCache, translationCache,
    isTranslating, setTranslatingPage, settingsOpen, setSettingsOpen,
    showOriginal, setShowOriginal,
    setPeekOriginal,
    reset, setPageLoading
  } = useViewerStore()

  const containerRef = useRef<HTMLDivElement>(null)
  // PDF 전용: 열린 pdfjs 문서 객체 및 데이터 URL 보관
  const pdfDocRef = useRef<any>(null)
  const pdfDataUrlRef = useRef<string>('')
  const PRELOAD_AHEAD = 5

  // ─── 만화 로드 ────────────────────────────────────────────────────────────
  useEffect(() => {
    const comic = comics.find(c => c.id === id) || currentComic
    if (!comic) { navigate('/'); return }
    setCurrentComic(comic)
    loadComic(comic)
    return () => {
      // PDF 문서 캐시 정리
      if (pdfDataUrlRef.current) clearPdfDocumentCache(pdfDataUrlRef.current)
      pdfDocRef.current = null
      pdfDataUrlRef.current = ''
      reset()
    }
  }, [id])

  const loadComic = async (comic: any) => {
    // ── PDF 전용 로딩 경로 ──────────────────────────────────────────────────
    if (comic.fileType === 'pdf') {
      const initialPage = comic.readingProgress.currentPage || 0

      // 번역 캐시 로드
      try {
        const savedCache = await window.api.loadTranslations(comic.id)
        if (savedCache && typeof savedCache === 'object') {
          Object.entries(savedCache).forEach(([page, data]) => {
            setTranslationCache(Number(page), data as PageTranslation)
          })
        }
      } catch {}

      // 파일 전체를 base64로 읽어 renderer에서 pdfjs로 렌더링
      const pdfDataUrl = await window.api.getPdfData(comic.filePath)
      pdfDataUrlRef.current = pdfDataUrl

      const doc = await loadPdfDocument(pdfDataUrl)
      pdfDocRef.current = doc

      const numPages = doc.numPages
      setPageCount(numPages)
      setCurrentPage(initialPage)

      // 초기 페이지 프리로드
      await preloadPdfPages(doc, initialPage, numPages)
      return
    }

    // ── CBZ / CBR / 폴더 기존 로딩 경로 ───────────────────────────────────
    const result = await window.api.extractPages(comic.filePath, comic.fileType)
    setPageCount(result.count)
    const initialPage = comic.readingProgress.currentPage || 0
    setCurrentPage(initialPage)

    // 번역 캐시 로드
    try {
      const savedCache = await window.api.loadTranslations(comic.id)
      if (savedCache && typeof savedCache === 'object') {
        Object.entries(savedCache).forEach(([page, data]) => {
          setTranslationCache(Number(page), data as PageTranslation)
        })
      }
    } catch {}

    preloadPages(comic, initialPage, result.count)
  }

  // ─── CBZ/CBR/폴더 프리로드 ───────────────────────────────────────────────
  const preloadPages = async (comic: any, startPage: number, total: number) => {
    const toLoad = Array.from({ length: PRELOAD_AHEAD + 1 }, (_, i) => startPage + i)
      .filter(p => p >= 0 && p < total)
    const result = await window.api.getPageImages(comic.filePath, comic.fileType, toLoad)
    const newPages: string[] = []
    Object.entries(result).forEach(([idx, img]) => { newPages[Number(idx)] = img as string })
    setPages(newPages)
  }

  // ─── PDF 프리로드 ─────────────────────────────────────────────────────────
  const preloadPdfPages = async (doc: any, startPage: number, total: number) => {
    const toLoad = Array.from({ length: PRELOAD_AHEAD + 1 }, (_, i) => startPage + i)
      .filter(p => p < total)
    const newPages: string[] = [...useViewerStore.getState().pages]
    await Promise.all(
      toLoad.map(async p => {
        const img = await renderPdfPage(doc, p)
        newPages[p] = img
      })
    )
    setPages(newPages)
  }

  // ─── 표시 페이지 인덱스 계산 (stale closure 방지용) ──────────────────────
  const computeVisibleIndices = (targetPage: number): number[] => {
    const { viewMode: vm, direction: dir, spreadOffset: off, pageCount: total } =
      useViewerStore.getState()
    if (vm === 'single') return [targetPage]
    if (targetPage === 0) return [0]
    const adjusted = targetPage + off
    let pair: number[]
    if (adjusted % 2 === 1) {
      pair = dir === 'rtl' ? [adjusted + 1, adjusted] : [adjusted, adjusted + 1]
    } else {
      pair = dir === 'rtl' ? [adjusted, adjusted - 1] : [adjusted - 1, adjusted]
    }
    return pair.filter(p => p >= 0 && p < total)
  }

  // ─── 페이지 이동 ─────────────────────────────────────────────────────────
  const goToPage = useCallback(async (page: number) => {
    if (!currentComic || page < 0 || page >= pageCount) return
    setCurrentPage(page)

    const now = new Date().toISOString()
    const progress = { currentPage: page, lastReadAt: now, isCompleted: page >= pageCount - 1 }
    window.api.updateReadingProgress(currentComic.id, progress)
    useAppStore.getState().addComic({ ...currentComic, readingProgress: progress })

    // ── PDF 페이지 로드 ────────────────────────────────────────────────────
    if (currentComic.fileType === 'pdf') {
      if (!pages[page] && pdfDocRef.current) {
        setPageLoading(page, true)
        const img = await renderPdfPage(pdfDocRef.current, page)
        const updated = [...useViewerStore.getState().pages]
        updated[page] = img
        setPages(updated)
        setPageLoading(page, false)
      }

      // 앞으로 프리로드
      if (pdfDocRef.current) {
        const ahead = viewMode === 'double' ? PRELOAD_AHEAD * 2 : PRELOAD_AHEAD
        const toPreload = Array.from({ length: ahead }, (_, i) => page + i + 1)
          .filter(p => p < pageCount && !useViewerStore.getState().pages[p])
        if (toPreload.length > 0) {
          const doc = pdfDocRef.current
          Promise.all(toPreload.map(async p => ({ p, img: await renderPdfPage(doc, p) })))
            .then(results => {
              const updated = [...useViewerStore.getState().pages]
              results.forEach(({ p, img }) => { updated[p] = img })
              setPages(updated)
            })
        }
      }
      return
    }

    // ── CBZ/CBR/폴더 페이지 로드 ──────────────────────────────────────────
    if (!pages[page]) {
      setPageLoading(page, true)
      const img = await window.api.getPageImage(currentComic.filePath, currentComic.fileType, page)
      const updated = [...pages]; updated[page] = img
      setPages(updated)
      setPageLoading(page, false)
    }

    const ahead = viewMode === 'double' ? PRELOAD_AHEAD * 2 : PRELOAD_AHEAD
    const toPreload = Array.from({ length: ahead }, (_, i) => page + i + 1)
      .filter(p => p < pageCount && !pages[p])
    if (toPreload.length > 0) {
      window.api.getPageImages(currentComic.filePath, currentComic.fileType, toPreload)
        .then((result: Record<number, string>) => {
          const updated = [...useViewerStore.getState().pages]
          Object.entries(result).forEach(([idx, img]) => { updated[Number(idx)] = img as string })
          setPages(updated)
        })
    }
  }, [currentComic, pageCount, pages, viewMode])

  const nextPage = useCallback(() => {
    const step = viewMode === 'double' ? 2 : 1
    goToPage(Math.min(currentPage + step, pageCount - 1))
  }, [currentPage, pageCount, viewMode, goToPage])

  const prevPage = useCallback(() => {
    const step = viewMode === 'double' ? 2 : 1
    goToPage(Math.max(currentPage - step, 0))
  }, [currentPage, viewMode, goToPage])

  // ─── 번역 ─────────────────────────────────────────────────────────────────
  const translatePageIndex = useCallback(async (pageIdx: number, force = false) => {
    const store = useViewerStore.getState()
    const comicNow = useAppStore.getState().currentComic
    const apiKey = useAppStore.getState().settings.apiKey

    if (!comicNow || !apiKey) return
    if (!force && store.translationCache[pageIdx]) return
    if (store.translatingPages.has(pageIdx)) return

    let imageSrc = store.pages[pageIdx]
    if (!imageSrc) {
      let waited = 0
      while (!imageSrc && waited < 3000) {
        await new Promise(r => setTimeout(r, 200))
        waited += 200
        imageSrc = useViewerStore.getState().pages[pageIdx]
      }
      if (!imageSrc) return
    }

    store.setTranslatingPage(pageIdx, true)
    try {
      const result = await window.api.translatePage(imageSrc, apiKey)

      // ── 이미지 자연 크기 획득 ────────────────────────────────────────────
      const { width: imgW, height: imgH } = await getImageNaturalSize(imageSrc)

      // ── API 좌표 → 픽셀 힌트로 변환 ─────────────────────────────────────
      // imageWidth === 1 → 비율(0-1) 모드, 그 외 → 픽셀 모드
      const isRatio = result.imageWidth <= 1

      const hints = result.bubbles.map((bubble: any) => {
        const bw = (bubble.width  ?? 0.1) * (isRatio ? imgW : 1)
        const bh = (bubble.height ?? 0.1) * (isRatio ? imgH : 1)
        // cx,cy(중심점) 방식 우선, 구버전 x,y(좌측상단) 방식도 허용
        const hasCxy = 'cx' in bubble && 'cy' in bubble
        const cx = (hasCxy ? (bubble.cx ?? 0) : (bubble.x ?? 0) + (bubble.width ?? 0) / 2)
                 * (isRatio ? imgW : 1)
        const cy = (hasCxy ? (bubble.cy ?? 0) : (bubble.y ?? 0) + (bubble.height ?? 0) / 2)
                 * (isRatio ? imgH : 1)
        return { cx, cy, width: bw, height: bh, shape: bubble.shape as string }
      })

      // ── 이미지 전체 스캔 → 실제 버블 위치 보정 ──────────────────────────
      const correctedPositions = await correctBubblePositions(imageSrc, hints)

      const correctedBubbles = result.bubbles.map((bubble: any, i: number) => ({
        ...bubble,
        x:      correctedPositions[i].x,
        y:      correctedPositions[i].y,
        width:  correctedPositions[i].width,
        height: correctedPositions[i].height,
      }))

      const pageData: PageTranslation = {
        bubbles: correctedBubbles,
        imageWidth:  imgW,   // 항상 픽셀 단위로 저장
        imageHeight: imgH,
      }
      store.setTranslationCache(pageIdx, pageData)
      const latestCache = useViewerStore.getState().translationCache
      await window.api.saveTranslations(comicNow.id, latestCache)
    } catch (e) {
      console.error('Translation error page', pageIdx, e)
    } finally {
      useViewerStore.getState().setTranslatingPage(pageIdx, false)
    }
  }, [])

  const translateVisiblePages = useCallback(async (force = false) => {
    const page = useViewerStore.getState().currentPage
    const indices = computeVisibleIndices(page)
    await Promise.all(indices.map(idx => translatePageIndex(idx, force)))
  }, [translatePageIndex])

  const handleTranslationToggle = useCallback(async () => {
    const newEnabled = !translationEnabled
    setTranslationEnabled(newEnabled)
    if (newEnabled) await translateVisiblePages(false)
  }, [translationEnabled, translateVisiblePages])

  const handleRefreshTranslation = useCallback(async () => {
    const page = useViewerStore.getState().currentPage
    const indices = computeVisibleIndices(page)
    indices.forEach(idx => clearTranslationCache(idx))
    await translateVisiblePages(true)
  }, [clearTranslationCache, translateVisiblePages])

  const handlePageChange = useCallback(async (page: number) => {
    await goToPage(page)
    if (useViewerStore.getState().translationEnabled) {
      const indices = computeVisibleIndices(page)
      await Promise.all(indices.map(idx => translatePageIndex(idx, false)))
    }
  }, [goToPage, translatePageIndex])

  const handleNextPage = useCallback(() => {
    const step = viewMode === 'double' ? 2 : 1
    const next = Math.min(currentPage + step, pageCount - 1)
    handlePageChange(next)
  }, [currentPage, pageCount, viewMode, handlePageChange])

  const handlePrevPage = useCallback(() => {
    const step = viewMode === 'double' ? 2 : 1
    const prev = Math.max(currentPage - step, 0)
    handlePageChange(prev)
  }, [currentPage, viewMode, handlePageChange])

  // ─── 키보드 단축키 ───────────────────────────────────────────────────────
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Escape: input 포커스와 무관하게 동작
      if (e.key === 'Escape') {
        if (useViewerStore.getState().settingsOpen) { setSettingsOpen(false) }
        else { navigate('/') }
        return
      }

      // Space: 번역 ON일 때 홀드 → 원문 보기 / 번역 OFF일 때 → 다음 페이지
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault()
        if (useViewerStore.getState().translationEnabled) {
          setPeekOriginal(true)   // 누르는 동안 원문
        } else {
          handleNextPage()         // 번역 OFF면 다음 페이지
        }
        return
      }

      if (e.target instanceof HTMLInputElement) return
      switch (e.key) {
        case 'ArrowRight': handleNextPage(); break
        case 'ArrowLeft':  handlePrevPage(); break
        case 't': case 'T': handleTranslationToggle(); break
        case 'o': case 'O': setShowOriginal(!useViewerStore.getState().showOriginal); break
        case 'f': case 'F':
          document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
          break
      }
    }

    // Space 떼면 번역 오버레이 복귀
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setPeekOriginal(false)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
    }
  }, [handleNextPage, handlePrevPage, handleTranslationToggle])

  if (!currentComic) return null

  return (
    <div ref={containerRef} className="flex flex-col h-full relative" style={{ background: 'var(--bg-base)' }}>
      <ViewerToolbar
        onBack={() => navigate('/')}
        onTranslate={handleTranslationToggle}
        onRefreshTranslation={handleRefreshTranslation}
        visible={true}
      />

      <PageView
        onNext={handleNextPage}
        onPrev={handlePrevPage}
        onPageClick={(x, _y, width) => {
          if (direction === 'rtl') x < width / 2 ? handleNextPage() : handlePrevPage()
          else x < width / 2 ? handlePrevPage() : handleNextPage()
        }}
      />

      <BottomBar
        currentPage={currentPage}
        pageCount={pageCount}
        onPageChange={handlePageChange}
        visible={true}
      />

      {settingsOpen && <SettingsPanel />}
    </div>
  )
}
