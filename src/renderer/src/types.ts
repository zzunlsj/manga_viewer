export interface BubbleTranslation {
  id: number
  x: number
  y: number
  width: number
  height: number
  original: string
  translated: string
  shape: 'ellipse' | 'rectangle' | 'jagged'
  textDirection?: 'vertical' | 'horizontal'
}

// 페이지 번역 결과 (이미지 크기 포함 → 좌표 스케일링에 필요)
export interface PageTranslation {
  bubbles: BubbleTranslation[]
  imageWidth: number
  imageHeight: number
}

export interface TranslationResult {
  bubbles: BubbleTranslation[]
  imageWidth: number
  imageHeight: number
}

declare global {
  interface Window {
    api: {
      openFile: () => Promise<string[] | null>
      openFolder: () => Promise<string | null>
      analyzeFile: (filePath: string) => Promise<any>
      analyzeFolder: (folderPath: string) => Promise<any>
      extractPages: (filePath: string, fileType: string) => Promise<{ paths: string[]; count: number }>
      getPageImage: (filePath: string, fileType: string, pageIndex: number) => Promise<string>
      getPageImages: (filePath: string, fileType: string, pageIndices: number[]) => Promise<Record<number, string>>
      clearPageCache: (filePath?: string) => Promise<void>
      // PDF 전용
      getPdfData: (filePath: string) => Promise<string>
      // 번역
      translatePage: (imageBase64: string, apiKey: string) => Promise<TranslationResult>
      getLibrary: () => Promise<{ comics: any[] }>
      saveComic: (comic: any) => Promise<void>
      removeComic: (comicId: string) => Promise<void>
      updateReadingProgress: (comicId: string, progress: any) => Promise<void>
      getSettings: () => Promise<any>
      saveSettings: (settings: any) => Promise<void>
      // 번역 캐시 영속화
      saveTranslations: (comicId: string, cache: Record<number, PageTranslation>) => Promise<void>
      loadTranslations: (comicId: string) => Promise<Record<number, PageTranslation>>
      // 메타데이터
      saveMetadata: (comicId: string, metadata: any) => Promise<void>
      batchUpdateMetadata: (updates: Array<{ id: string; metadata: any }>) => Promise<void>
      extractMetadataFromCover: (imageBase64: string, apiKey: string) => Promise<any>
    }
  }
}
