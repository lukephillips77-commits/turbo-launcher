import { useEffect, useState } from 'react'
import type { LauncherSettings } from '../../electron/settings'

interface VersionInfo {
  id: string
  label: string
  subtitle: string
  locked: boolean
}

interface Props {
  settings: LauncherSettings
  paths: { turboRoot: string; gameDir: string; modsDir: string; logsDir: string } | null
  onSave: (partial: Partial<LauncherSettings>) => Promise<void>
}

export function SettingsView({ settings, paths, onSave }: Props) {
  const [draft, setDraft] = useState(settings)
  const [saved, setSaved] = useState(false)
  const [versions, setVersions] = useState<VersionInfo[]>([])
  const [selectedId, setSelectedId] = useState('turbo-1.8.9')

  useEffect(() => {
    setDraft(settings)
  }, [settings])

  useEffect(() => {
    void window.turbo.getVersions().then((res) => {
      setVersions(res.versions)
      setSelectedId(res.selectedId)
    })
  }, [])

  const update = <K extends keyof LauncherSettings>(key: K, value: LauncherSettings[K]) => {
    setDraft((d) => {
      const next = { ...d, [key]: value }
      if (key === 'closeOnLaunch' && value === true) next.keepLauncherOpen = false
      if (key === 'keepLauncherOpen' && value === true) next.closeOnLaunch = false
      return next
    })
    setSaved(false)
  }

  const save = async () => {
    await onSave(draft)
    setSaved(true)
  }

  return (
    <div className="page">
      <h1 className="page-title">Settings</h1>
      <p className="page-sub">Game, JVM, and launcher behavior. Data stays under TurboLauncher.</p>

      <div className="panel" style={{ marginBottom: 18 }}>
        <h2>Versions</h2>
        <div className="version-list">
          {versions.map((v) => (
            <div
              key={v.id}
              className={`version-item ${selectedId === v.id ? 'active' : ''} ${v.locked ? 'locked' : ''}`}
            >
              <div>
                <h3>{v.label}</h3>
                <p>{v.subtitle}</p>
              </div>
              <button
                className="btn"
                disabled={v.locked}
                onClick={() => !v.locked && setSelectedId(v.id)}
              >
                {v.locked ? 'Soon' : selectedId === v.id ? 'Selected' : 'Select'}
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="form-grid">
        <div className="field">
          <label>RAM — {draft.ramMb} MB</label>
          <input
            type="range"
            min={512}
            max={8192}
            step={256}
            value={draft.ramMb}
            onChange={(e) => update('ramMb', Number(e.target.value))}
          />
        </div>
        <div className="field">
          <label>Launch mode</label>
          <select
            value={draft.launchMode}
            onChange={(e) => update('launchMode', e.target.value as LauncherSettings['launchMode'])}
          >
            <option value="offline">Offline / Dev (testing)</option>
            <option value="microsoft">Microsoft (requires Azure + Mojang API)</option>
          </select>
        </div>
        <div className="field">
          <label>Resolution width</label>
          <input
            type="number"
            min={640}
            max={7680}
            value={draft.resolutionWidth}
            onChange={(e) => update('resolutionWidth', Number(e.target.value))}
          />
        </div>
        <div className="field">
          <label>Resolution height</label>
          <input
            type="number"
            min={480}
            max={4320}
            value={draft.resolutionHeight}
            onChange={(e) => update('resolutionHeight', Number(e.target.value))}
          />
        </div>
        <div className="field">
          <label>Offline username</label>
          <input
            value={draft.offlineUsername}
            maxLength={16}
            onChange={(e) => update('offlineUsername', e.target.value)}
          />
        </div>
        <div className="field">
          <label>Azure tenant</label>
          <input
            value={draft.azureTenant}
            onChange={(e) => update('azureTenant', e.target.value)}
            placeholder="consumers"
          />
        </div>
        <div className="field full">
          <label>Game folder</label>
          <input
            value={draft.gameDir}
            onChange={(e) => update('gameDir', e.target.value)}
            placeholder={paths?.gameDir}
          />
        </div>
        <div className="field full">
          <label>Extra JVM args</label>
          <textarea
            value={draft.javaArgs}
            onChange={(e) => update('javaArgs', e.target.value)}
            placeholder="-XX:+UseG1GC"
          />
        </div>
        <div className="field full">
          <label>Azure client ID (your app only)</label>
          <input
            value={draft.azureClientId}
            onChange={(e) => update('azureClientId', e.target.value.trim())}
            placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
          />
        </div>
        <div className="field full">
          <div className="toggle-row">
            <div>
              <strong>Close launcher when game starts</strong>
              <span>Hide Turbo Launcher after a successful Play</span>
            </div>
            <input
              type="checkbox"
              checked={draft.closeOnLaunch}
              onChange={(e) => update('closeOnLaunch', e.target.checked)}
            />
          </div>
        </div>
        <div className="field full">
          <div className="toggle-row">
            <div>
              <strong>Keep launcher open</strong>
              <span>Stay open in the background while Minecraft runs</span>
            </div>
            <input
              type="checkbox"
              checked={draft.keepLauncherOpen}
              onChange={(e) => update('keepLauncherOpen', e.target.checked)}
            />
          </div>
        </div>
      </div>

      <div className="actions">
        <button className="btn primary" onClick={() => void save()}>
          Save settings
        </button>
        <button className="btn" onClick={() => void window.turbo.openModsFolder()}>
          Open mods folder
        </button>
        <button className="btn" onClick={() => paths && void window.turbo.openPath(paths.turboRoot)}>
          Open TurboLauncher data
        </button>
        <button
          className="btn ghost"
          onClick={() => paths && void window.turbo.openPath(draft.gameDir || paths.gameDir)}
        >
          Open game folder
        </button>
        {saved && <span style={{ color: 'var(--ok)', alignSelf: 'center' }}>Saved</span>}
      </div>

      <div className="callout">
        <strong>Data isolation:</strong> this launcher never writes to{' '}
        <code>~/Library/Application Support/minecraft</code>. Everything lives under{' '}
        <code>~/Library/Application Support/TurboLauncher/</code>.
      </div>
    </div>
  )
}
