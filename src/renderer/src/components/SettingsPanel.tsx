import { useAppStore } from '../store/appStore'
import { useViewerStore } from '../store/viewerStore'

export default function SettingsPanel() {
  const { settings, setSettings } = useAppStore()
  const { setSettingsOpen, direction, setDirection, viewMode, setViewMode, fitMode, setFitMode } = useViewerStore()

  const update = (key: string, value: any) => {
    const updated = { ...settings, [key]: value }
    setSettings(updated)
    window.api.saveSettings(updated)
  }

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={() => setSettingsOpen(false)} />
      <div
        className="fixed z-50 panel p-4"
        style={{ right: 8, top: 48, width: 280 }}
      >
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>뷰어 설정</span>
          <button onClick={() => setSettingsOpen(false)} className="icon-btn text-xs">✕</button>
        </div>

        <div style={{ height: 1, background: 'var(--border-subtle)', marginBottom: 12 }} />

        {/* 읽기 방향 */}
        <SectionLabel>읽기 방향</SectionLabel>
        <RadioGroup
          options={[{ label: '좌→우', value: 'ltr' }, { label: '우→좌 (일본)', value: 'rtl' }]}
          value={direction}
          onChange={v => { setDirection(v as any); update('defaultDirection', v) }}
        />

        {/* 페이지 보기 */}
        <SectionLabel>페이지 보기</SectionLabel>
        <RadioGroup
          options={[{ label: '단일', value: 'single' }, { label: '두 장', value: 'double' }]}
          value={viewMode}
          onChange={v => { setViewMode(v as any); update('defaultViewMode', v) }}
        />

        {/* 이미지 맞춤 */}
        <SectionLabel>이미지 맞춤</SectionLabel>
        <RadioGroup
          options={[
            { label: '높이 맞춤', value: 'height' },
            { label: '폭 맞춤', value: 'width' },
            { label: '화면 맞춤', value: 'screen' },
            { label: '원본 크기', value: 'original' }
          ]}
          value={fitMode}
          onChange={v => { setFitMode(v as any); update('defaultFitMode', v) }}
        />

        {/* 배경색 */}
        <SectionLabel>배경색</SectionLabel>
        <div className="flex gap-2 mb-3">
          {[{ label: '검정', value: '#0f0f0f' }, { label: '흰색', value: '#f5f5f5' }, { label: '회색', value: '#4a4a4a' }].map(opt => (
            <button
              key={opt.value}
              onClick={() => {
                update('backgroundColor', opt.value)
                document.documentElement.style.setProperty('--bg-base', opt.value)
              }}
              className="flex items-center gap-1.5 h-7 px-2 rounded-md text-xs transition-all"
              style={{
                background: settings.backgroundColor === opt.value ? 'var(--accent-muted)' : 'transparent',
                border: settings.backgroundColor === opt.value ? '1px solid var(--accent)' : '1px solid var(--border-subtle)',
                color: 'var(--text-secondary)'
              }}
            >
              <div className="w-3 h-3 rounded-full" style={{ background: opt.value, border: '1px solid rgba(255,255,255,0.2)' }} />
              {opt.label}
            </button>
          ))}
        </div>

        {/* 번역 설정 */}
        <SectionLabel>번역 설정</SectionLabel>

        {/* API Key */}
        <div className="mb-2">
          <label className="block text-xs mb-1" style={{ color: 'var(--text-tertiary)' }}>Claude API Key</label>
          <input
            type="password"
            value={settings.apiKey}
            onChange={e => update('apiKey', e.target.value)}
            placeholder="sk-ant-..."
            className="w-full h-7 px-2 text-xs rounded-md outline-none"
            style={{ background: 'var(--bg-base)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
          />
        </div>

        {/* 오버레이 투명도 */}
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>오버레이 투명도</span>
          <span className="text-xs" style={{ color: 'var(--text-tertiary)' }}>{settings.overlayOpacity}%</span>
        </div>
        <input
          type="range"
          min={30}
          max={100}
          value={settings.overlayOpacity}
          onChange={e => update('overlayOpacity', Number(e.target.value))}
          className="w-full mb-3"
          style={{ accentColor: 'var(--accent)' }}
        />

        {/* 폰트 크기 */}
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>번역 폰트 크기</span>
          <span className="text-xs" style={{ color: 'var(--text-tertiary)' }}>{settings.translationFontSize}px</span>
        </div>
        <input
          type="range"
          min={10}
          max={18}
          value={settings.translationFontSize}
          onChange={e => update('translationFontSize', Number(e.target.value))}
          className="w-full mb-3"
          style={{ accentColor: 'var(--accent)' }}
        />

        {/* 원문 함께 표시 */}
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={settings.showOriginalText}
            onChange={e => update('showOriginalText', e.target.checked)}
            className="rounded"
          />
          <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>원문 함께 표시</span>
        </label>
      </div>
    </>
  )
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[11px] font-medium uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-tertiary)', letterSpacing: '0.6px' }}>
      {children}
    </div>
  )
}

function RadioGroup({ options, value, onChange }: { options: { label: string; value: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-col gap-0.5 mb-3">
      {options.map(opt => (
        <button
          key={opt.value}
          onClick={() => onChange(opt.value)}
          className="flex items-center gap-2 h-8 px-2 rounded-md text-left text-xs transition-all"
          style={{
            background: value === opt.value ? 'var(--accent-muted)' : 'transparent',
            color: value === opt.value ? 'var(--accent)' : 'var(--text-secondary)'
          }}
          onMouseEnter={e => { if (value !== opt.value) (e.currentTarget as HTMLElement).style.background = 'var(--bg-overlay)' }}
          onMouseLeave={e => { if (value !== opt.value) (e.currentTarget as HTMLElement).style.background = 'transparent' }}
        >
          <div className="w-3.5 h-3.5 rounded-full border flex items-center justify-center flex-shrink-0"
            style={{ borderColor: value === opt.value ? 'var(--accent)' : 'var(--border-default)' }}>
            {value === opt.value && <div className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--accent)' }} />}
          </div>
          {opt.label}
        </button>
      ))}
    </div>
  )
}
