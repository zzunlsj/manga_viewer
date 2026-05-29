import { useAppStore } from '../store/appStore'
import { useViewerStore } from '../store/viewerStore'

interface Props {
  onBack: () => void
  onTranslate: () => void
  onRefreshTranslation: () => void
  visible: boolean
}

export default function ViewerToolbar({ onBack, onTranslate, onRefreshTranslation, visible }: Props) {
  const { currentComic } = useAppStore()
  const {
    translationEnabled, showOriginal, setShowOriginal,
    isTranslating, settingsOpen, setSettingsOpen, translatingPages
  } = useViewerStore()

  return (
    <div
      className="flex items-center gap-2 px-3 transition-all duration-200 flex-shrink-0"
      style={{
        height: 40,
        background: 'var(--bg-surface)',
        borderBottom: '1px solid var(--border-subtle)',
        backdropFilter: 'blur(12px)',
        opacity: 1,
        pointerEvents: 'all',
        paddingRight: 160,
        WebkitAppRegion: 'drag' as any
      }}
    >
      {/* 뒤로가기 */}
      <button
        onClick={onBack}
        className="icon-btn flex-shrink-0"
        title="라이브러리로"
        style={{ WebkitAppRegion: 'no-drag' } as any}
      >
        ←
      </button>

      {/* 제목 */}
      <span
        className="text-sm font-medium truncate"
        style={{ color: 'var(--text-primary)', maxWidth: 280, flexShrink: 1 }}
      >
        {currentComic?.title || ''}
      </span>

      <div className="flex-1" />

      {/* 버튼 그룹 */}
      <div className="flex items-center gap-1.5" style={{ WebkitAppRegion: 'no-drag' } as any}>

        {/* 번역 ON/OFF */}
        <button
          onClick={onTranslate}
          disabled={isTranslating}
          className={`toolbar-btn ${translationEnabled ? 'toolbar-btn-active' : 'toolbar-btn-default'}`}
          title="번역 ON/OFF (T)"
        >
          <span
            style={{
              display: 'inline-block',
              animation: isTranslating ? 'spin 0.8s linear infinite' : 'none',
              fontSize: 14,
              lineHeight: 1,
            }}
          >
            {isTranslating ? '↻' : '🌐'}
          </span>
          <span>{isTranslating ? '번역 중...' : '번역'}</span>
        </button>

        {/* 번역 ON 상태일 때만 표시 */}
        {translationEnabled && (
          <>
            {/* 원문/번역 세그먼트 */}
            <div
              className="flex items-center p-0.5 rounded-md"
              style={{ background: 'var(--bg-elevated)' }}
            >
              <button
                onClick={() => setShowOriginal(true)}
                className="h-6 px-2.5 text-xs font-medium rounded transition-all"
                style={{
                  background: showOriginal ? 'var(--accent)' : 'transparent',
                  color: showOriginal ? 'white' : 'var(--text-secondary)'
                }}
                title="원문 보기 (O)"
              >
                원문
              </button>
              <button
                onClick={() => setShowOriginal(false)}
                className="h-6 px-2.5 text-xs font-medium rounded transition-all"
                style={{
                  background: !showOriginal ? 'var(--accent)' : 'transparent',
                  color: !showOriginal ? 'white' : 'var(--text-secondary)'
                }}
                title="번역 보기 (O)"
              >
                번역
              </button>
            </div>

            {/* 번역 갱신 버튼 */}
            <button
              onClick={onRefreshTranslation}
              disabled={isTranslating}
              className="toolbar-btn-default"
              title="현재 페이지 번역 다시 받기"
              style={{ padding: '0 8px', height: 28 }}
            >
              🔄
            </button>
          </>
        )}

        {/* 설정 */}
        <button
          onClick={() => setSettingsOpen(!settingsOpen)}
          className={`icon-btn ${settingsOpen ? 'text-[--accent]' : ''}`}
          title="뷰어 설정"
        >
          ⚙️
        </button>

        {/* 전체화면 */}
        <button
          onClick={() => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()}
          className="icon-btn"
          title="전체화면 (F)"
        >
          ⛶
        </button>
      </div>
    </div>
  )
}
