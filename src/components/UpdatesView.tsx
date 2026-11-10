import { useEffect, useState } from 'react'

interface ChangelogEntry {
  version: string
  date: string
  title: string
  highlights: string[]
}

interface UpdateStatus {
  launcher: { current: string; latest: string; status: string; note: string }
  client: { present: boolean; path: string | null; status: string; note: string }
  checkedAt: string
}

export function UpdatesView() {
  const [status, setStatus] = useState<UpdateStatus | null>(null)
  const [changelog, setChangelog] = useState<ChangelogEntry[]>([])
  const [busy, setBusy] = useState(false)

  const check = async () => {
    setBusy(true)
    const [u, c] = await Promise.all([window.turbo.checkUpdates(), window.turbo.getChangelog()])
    setStatus(u)
    setChangelog(c)
    setBusy(false)
  }

  useEffect(() => {
    void check()
  }, [])

  return (
    <div className="page">
      <h1 className="page-title">Updates</h1>
      <p className="page-sub">
        What’s new, plus placeholders for launcher self-update and client jar checks.
      </p>

      <div className="actions" style={{ marginTop: 0, marginBottom: 18 }}>
        <button className="btn primary" disabled={busy} onClick={() => void check()}>
          {busy ? 'Checking…' : 'Check for updates'}
        </button>
      </div>

      {status && (
        <div className="form-grid" style={{ marginBottom: 22 }}>
          <div className="panel">
            <h2>Launcher</h2>
            <div className="status-line">v{status.launcher.current}</div>
            <div className="status-detail">{status.launcher.note}</div>
            <div className="meta-row" style={{ marginTop: 10 }}>
              <span>Status: {status.launcher.status}</span>
            </div>
          </div>
          <div className="panel">
            <h2>Turbo Client jar</h2>
            <div className="status-line">{status.client.present ? 'Found locally' : 'Not found'}</div>
            <div className="status-detail">{status.client.note}</div>
            <div className="meta-row" style={{ marginTop: 10 }}>
              <span>Status: {status.client.status}</span>
            </div>
          </div>
        </div>
      )}

      <div className="panel">
        <h2>What’s New</h2>
        <div className="changelog-list">
          {changelog.map((entry) => (
            <article key={entry.version} className="changelog-item">
              <h3>
                {entry.title} · v{entry.version}
              </h3>
              <div className="meta">{entry.date}</div>
              <ul>
                {entry.highlights.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </div>
  )
}
