import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('api', {
  // 다이얼로그
  openFile: () => ipcRenderer.invoke('dialog:openFile'),
  openFolder: () => ipcRenderer.invoke('dialog:openFolder'),

  // 파일 분석
  analyzeFile: (filePath: string) => ipcRenderer.invoke('file:analyze', filePath),
  analyzeFolder: (folderPath: string) => ipcRenderer.invoke('folder:analyze', folderPath),

  // 페이지 추출
  extractPages: (filePath: string, fileType: string) =>
    ipcRenderer.invoke('comic:extractPages', filePath, fileType),
  getPageImage: (filePath: string, fileType: string, pageIndex: number) =>
    ipcRenderer.invoke('comic:getPageImage', filePath, fileType, pageIndex),
  getPageImages: (filePath: string, fileType: string, pageIndices: number[]) =>
    ipcRenderer.invoke('comic:getPageImages', filePath, fileType, pageIndices),
  clearPageCache: (filePath?: string) =>
    ipcRenderer.invoke('comic:clearCache', filePath),

  // PDF 데이터 (renderer에서 pdfjs-dist로 직접 렌더링)
  getPdfData: (filePath: string) =>
    ipcRenderer.invoke('pdf:getData', filePath),

  // 번역
  translatePage: (imageBase64: string, apiKey: string) =>
    ipcRenderer.invoke('translate:page', imageBase64, apiKey),

  // 라이브러리
  getLibrary: () => ipcRenderer.invoke('library:get'),
  saveComic: (comic: any) => ipcRenderer.invoke('library:save', comic),
  removeComic: (comicId: string) => ipcRenderer.invoke('library:remove', comicId),
  updateReadingProgress: (comicId: string, progress: any) =>
    ipcRenderer.invoke('library:updateProgress', comicId, progress),

  // 설정
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings: any) => ipcRenderer.invoke('settings:save', settings),

  // 번역 캐시 영속화
  saveTranslations: (comicId: string, cache: any) =>
    ipcRenderer.invoke('translations:save', comicId, cache),
  loadTranslations: (comicId: string) =>
    ipcRenderer.invoke('translations:load', comicId),

  // 메타데이터
  saveMetadata: (comicId: string, metadata: any) =>
    ipcRenderer.invoke('metadata:save', comicId, metadata),
  batchUpdateMetadata: (updates: Array<{ id: string; metadata: any }>) =>
    ipcRenderer.invoke('metadata:batchUpdate', updates),
  extractMetadataFromCover: (imageBase64: string, apiKey: string) =>
    ipcRenderer.invoke('metadata:extractFromCover', imageBase64, apiKey),
})
