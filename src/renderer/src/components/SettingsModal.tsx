import { useAppStore } from '../store/appStore'

interface Props {
  onClose: () => void
}

export default function SettingsModal({ onClose }: Props) {
  const { settings, setSettings } = useAppStore()

  const update = (key: string, value: any) => {
    const updated = { ...settings, [key]: value }
    setSettings(updated)
    window.api.saveSettings(updated)
  }

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.6)' }} onClick={onClose}>
        <div className="panel p-6 w-96" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-between mb-4">
            <span className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>앱 설정</span>
            <button onClick={onClose} className="icon-btn">✕</button>
          </div>

          <div style={{ height: 1, background: 'var(--border-subtle)', marginBottom: 16 }} />

          {/* Claude API Key */}
          <div className="mb-4">
            <label className="block text-xs font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>
              Claude API Key
            </label>
            <input
              type="password"
              value={settings.apiKey}
              onChange={e => update('apiKey', e.target.value)}
              placeholder="sk-ant-api..."
              className="w-full h-9 px-3 text-sm rounded-lg outline-none"
              style={{ background: 'var(--bg-base)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
            />
            <p className="text-xs mt-1" style={{ color: 'var(--text-tertiary)' }}>
              번역 기능 사용 시 필요합니다. Anthropic Console에서 발급받으세요.
            </p>
          </div>

          {/* 기본 읽기 방향 */}
          <div className="mb-4">
            <label className="block text-xs font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>
              기본 읽기 방향
            </label>
            <div className="flex gap-2">
              {[{ label: '좌→우 (서양)', value: 'ltr' }, { label: '우→좌 (일본)', value: 'rtl' }].map(opt => (
                <button
                  key={opt.value}
                  onClick={() => update('defaultDirection', opt.value)}
                  className="flex-1 h-8 rounded-lg text-xs font-medium transition-all"
                  style={{
                    background: settings.defaultDirection === opt.value ? 'var(--accent)' : 'var(--bg-elevated)',
                    color: settings.defaultDirection === opt.value ? 'white' : 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)'
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* 기본 뷰 모드 */}
          <div className="mb-4">
            <label className="block text-xs font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>
              기본 페이지 보기
            </label>
            <div className="flex gap-2">
              {[{ label: '단일', value: 'single' }, { label: '두 장', value: 'double' }].map(opt => (
                <button
                  key={opt.value}
                  onClick={() => update('defaultViewMode', opt.value)}
                  className="flex-1 h-8 rounded-lg text-xs font-medium transition-all"
                  style={{
                    background: settings.defaultViewMode === opt.value ? 'var(--accent)' : 'var(--bg-elevated)',
                    color: settings.defaultViewMode === opt.value ? 'white' : 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)'
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end mt-6">
            <button onClick={onClose} className="toolbar-btn-active" style={{ height: 36, padding: '0 20px' }}>
              확인
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
