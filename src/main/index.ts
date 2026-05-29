import { app, shell, BrowserWindow, ipcMain, dialog } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { handleFileOpen, handleFolderOpen, extractPages, getPageImage, getPageImages, clearPageCache, getPdfFileData } from './fileHandler'
import { translatePage } from './claudeApi'
import { getLibrary, saveComic, removeComic, updateReadingProgress, getSettings, saveSettings, saveTranslations, loadTranslations, saveComicMetadata, batchUpdateComics } from './store'

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#0f0f0f',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#1c1c1c',
      symbolColor: '#ffffff',
      height: 40
    },
    // 윈도우 컨트롤 버튼 영역(약 138px) 고려한 최소 너비
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.manga-viewer')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // IPC 핸들러 등록
  ipcMain.handle('dialog:openFile', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Comic Files', extensions: ['cbz', 'cbr', 'pdf', 'zip'] }
      ]
    })
    if (result.canceled) return null
    return result.filePaths
  })

  ipcMain.handle('dialog:openFolder', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory']
    })
    if (result.canceled) return null
    return result.filePaths[0]
  })

  ipcMain.handle('file:analyze', async (_, filePath: string) => {
    return handleFileOpen(filePath)
  })

  ipcMain.handle('folder:analyze', async (_, folderPath: string) => {
    return handleFolderOpen(folderPath)
  })

  ipcMain.handle('comic:extractPages', async (_, filePath: string, fileType: string) => {
    return extractPages(filePath, fileType)
  })

  ipcMain.handle('comic:getPageImage', async (_, filePath: string, fileType: string, pageIndex: number) => {
    return getPageImage(filePath, fileType, pageIndex)
  })

  // 여러 페이지 병렬 로드
  ipcMain.handle('comic:getPageImages', async (_, filePath: string, fileType: string, pageIndices: number[]) => {
    return getPageImages(filePath, fileType, pageIndices)
  })

  // 페이지 캐시 초기화
  ipcMain.handle('comic:clearCache', async (_, filePath?: string) => {
    clearPageCache(filePath)
  })

  // PDF 원본 데이터 반환 (renderer에서 pdfjs-dist로 직접 렌더링)
  ipcMain.handle('pdf:getData', async (_, filePath: string) => {
    return getPdfFileData(filePath)
  })

  ipcMain.handle('translate:page', async (_, imageBase64: string, apiKey: string) => {
    return translatePage(imageBase64, apiKey)
  })

  ipcMain.handle('library:get', async () => {
    return getLibrary()
  })

  ipcMain.handle('library:save', async (_, comic: any) => {
    return saveComic(comic)
  })

  ipcMain.handle('library:remove', async (_, comicId: string) => {
    return removeComic(comicId)
  })

  ipcMain.handle('library:updateProgress', async (_, comicId: string, progress: any) => {
    return updateReadingProgress(comicId, progress)
  })

  ipcMain.handle('settings:get', async () => {
    return getSettings()
  })

  ipcMain.handle('settings:save', async (_, settings: any) => {
    return saveSettings(settings)
  })

  ipcMain.handle('translations:save', async (_, comicId: string, cache: any) => {
    return saveTranslations(comicId, cache)
  })

  ipcMain.handle('translations:load', async (_, comicId: string) => {
    return loadTranslations(comicId)
  })

  // 메타데이터 저장 (수동 입력)
  ipcMain.handle('metadata:save', async (_, comicId: string, metadata: any) => {
    return saveComicMetadata(comicId, metadata)
  })

  // 배치 메타데이터 업데이트 (시리즈 정리용)
  ipcMain.handle('metadata:batchUpdate', async (_, updates: Array<{ id: string; metadata: any }>) => {
    return batchUpdateComics(updates)
  })

  // 표지 이미지에서 메타데이터 자동 추출 (Claude Vision)
  ipcMain.handle('metadata:extractFromCover', async (_, imageBase64: string, apiKey: string) => {
    if (!apiKey || !imageBase64) return null
    try {
      const Anthropic = (await import('@anthropic-ai/sdk')).default
      const client = new Anthropic({ apiKey })
      const mediaType = imageBase64.match(/^data:image\/(\w+);base64,/)
        ? `image/${imageBase64.match(/^data:image\/(\w+);base64,/)![1]}` as any
        : 'image/jpeg'
      const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, '')
      const response = await client.messages.create({
        model: 'claude-haiku-4-5',
        max_tokens: 512,
        temperature: 0,
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: mediaType, data: base64Data } },
            { type: 'text', text: `이 만화책 표지에서 정보를 추출해주세요.
순수 JSON만 반환 (마크다운 없이):
{
  "seriesTitle": "시리즈 제목 (권/화 번호 제외)",
  "number": 숫자 또는 null,
  "episodeType": "volume 또는 episode",
  "writer": "글(스토리) 작가명 또는 null",
  "artist": "그림(작화) 작가명 또는 null"
}
규칙:
- episodeType: 권 단위면 "volume", 화 단위면 "episode"
- 작가가 한 명이면 writer와 artist에 동일하게 입력
- 글/그림이 구분되면 각각 입력
- 작가 정보가 없으면 null` }
          ]
        }]
      })
      const text = response.content[0].type === 'text' ? response.content[0].text : ''
      const match = text.match(/\{[\s\S]*\}/)
      if (match) return JSON.parse(match[0])
    } catch (e) { console.error('Cover extraction error:', e) }
    return null
  })

  createWindow()

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
