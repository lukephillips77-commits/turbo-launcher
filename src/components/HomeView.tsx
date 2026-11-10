import type { ProgressEvent } from '../../electron/progress'
import type { LauncherSettings } from '../../electron/settings'

interface NewsItem {
  id: string
  title: string
  body: string
  date: string
  tag?: string
}

interface Props {
  settings: LauncherSettings
  progress: ProgressEvent
  news: NewsItem[]
  busy: boolean
  error: string | null
  installComplete: boolean
  modeLabel: string
  paths: { turboRoot: string; gameDir: string; modsDir: string; logsDir: string } | null
  username: string
  onPlay: () => void
  onInstall: () => void
  onOpenMods: () => void
  onOpenNews: () => void
}

export function HomeView({
  settings,
  progress,
  news,
  busy,
  error,
  installComplete,
  modeLabel,
  paths,
  username,
  onPlay,
  onInstall,
  onOpenMods,
  onOpenNews,
}: Props) {
  const offline = settings.launchMode === 'offline'
  const featured = news.slice(0, 3)

  return (
    <div className="home-layout">
      <section className="hero">
        <div className="hero-top">
          <span className="version-pill">Turbo 1.8.9 · Forge</span>
          <div className="meta-row">
            <span>{installComplete ? 'Install ready' : 'Needs install'}</span>
            <span>RAM {settings.ramMb} MB</span>
          </div>
        </div>

        <div className="hero-player">
          <span className="avatar lg">{username.slice(0, 1).toUpperCase()}</span>
          <div className="who">
            <div className="label">Playing as</div>
            <div className="name">{username}</div>
          </div>
        </div>

        <div className="hero-kicker">Forge 1.8.9 · QoL Client</div>
        <h1 className="hero-title">Turbo Client</h1>
        <p className="hero-copy">
          One-click install for Java 8, Minecraft 1.8.9, Forge, and Turbo — isolated under
          Application Support/TurboLauncher. No Electron or Node install for players.
        </p>
        <div className="play-row">
          <button className="play-btn" disabled={busy} onClick={onPlay}>
            {busy ? 'Working' : 'Play'}
          </button>
          <span className={`mode-pill ${offline ? '' : 'online'}`}>{modeLabel}</span>
          {!installComplete && (
            <button className="btn ghost" disabled={busy} onClick={onInstall}>
              Install only
            </button>
          )}
          <button className="btn ghost" onClick={onOpenMods}>
            Open mods folder
          </button>
        </div>
        {paths && (
          <div className="meta-row" style={{ position: 'relative', zIndex: 1 }}>
            <span>{paths.gameDir}</span>
          </div>
        )}
      </section>

      <aside className="side-col">
        <div className="panel">
          <div className="panel-head">
            <h2>Status</h2>
            <span style={{ color: 'var(--muted)', fontSize: 12 }}>{progress.phase}</span>
          </div>
          <div className="status-line">{progress.message}</div>
          <div className="status-detail">{progress.detail || ' '}</div>
          <div className="progress" aria-label="progress">
            <span style={{ width: `${Math.max(0, Math.min(100, progress.percent))}%` }} />
          </div>
          <div className="progress-meta">
            <span>{busy ? 'Downloading / launching' : 'Idle'}</span>
            <span>{Math.round(progress.percent)}%</span>
          </div>
          {error && <div className="error-text">{error}</div>}
        </div>

        <div className="panel" style={{ flex: 1 }}>
          <div className="panel-head">
            <h2>Featured</h2>
            <button className="btn ghost" style={{ padding: '6px 10px' }} onClick={onOpenNews}>
              All news
            </button>
          </div>
          <div className="news-grid" style={{ gridTemplateColumns: '1fr' }}>
            {featured.map((item) => (
              <article key={item.id} className="news-card">
                {item.tag && <span className="tag">{item.tag}</span>}
                <h3>{item.title}</h3>
                <p>{item.body}</p>
                <div className="news-date">{item.date}</div>
              </article>
            ))}
          </div>
        </div>
      </aside>
    </div>
  )
}
