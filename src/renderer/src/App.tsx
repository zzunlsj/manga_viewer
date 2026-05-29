import { useEffect } from 'react'
import { Routes, Route } from 'react-router-dom'
import Library from './pages/Library'
import Viewer from './pages/Viewer'
import SeriesDetail from './pages/SeriesDetail'
import AuthorPage from './pages/AuthorPage'
import { useAppStore } from './store/appStore'
import { useViewerStore } from './store/viewerStore'

export default function App() {
  const { setComics, setSettings } = useAppStore()
  const { setDirection, setViewMode, setFitMode } = useViewerStore()

  useEffect(() => {
    const init = async () => {
      const [library, appSettings] = await Promise.all([
        window.api.getLibrary(),
        window.api.getSettings()
      ])
      setComics(library.comics)
      setSettings(appSettings)
      setDirection(appSettings.defaultDirection)
      setViewMode(appSettings.defaultViewMode)
      setFitMode(appSettings.defaultFitMode)
      document.documentElement.style.setProperty('--bg-base', appSettings.backgroundColor)
    }
    init()
  }, [])

  return (
    <div className="w-full h-full" style={{ background: '#0a0a0a' }}>
      <Routes>
        <Route path="/" element={<Library />} />
        <Route path="/series/:key" element={<SeriesDetail />} />
        <Route path="/author/:name" element={<AuthorPage />} />
        <Route path="/viewer/:id" element={<Viewer />} />
      </Routes>
    </div>
  )
}
