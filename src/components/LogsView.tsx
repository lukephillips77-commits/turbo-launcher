import { useEffect, useState } from 'react'

export function LogsView() {
  const [path, setPath] = useState<string | null>(null)
  const [content, setContent] = useState('Loading…')

  const load = async () => {
    const res = await window.turbo.getLastLog()
    setPath(res.path)
    setContent(res.content || 'No log content.')
  }

  useEffect(() => {
    void load()
  }, [])

  return (
    <div className="page">
      <h1 className="page-title">Logs</h1>
      <p className="page-sub">Last Minecraft launch log written under TurboLauncher/logs.</p>
      <div className="actions" style={{ marginTop: 0, marginBottom: 14 }}>
        <button className="btn primary" onClick={() => void load()}>
          Refresh
        </button>
        {path && (
          <button className="btn" onClick={() => void window.turbo.openPath(path)}>
            Reveal log file
          </button>
        )}
      </div>
      {path && (
        <div className="meta-row" style={{ marginBottom: 10 }}>
          <span>{path}</span>
        </div>
      )}
      <pre className="log-view">{content}</pre>
    </div>
  )
}
