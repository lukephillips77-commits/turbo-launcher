import { useEffect, useMemo, useState } from 'react'
import type { ProgressEvent } from '../electron/progress'
import type { AccountEntry, LauncherSettings } from '../electron/settings'
import { HomeView } from './components/HomeView'
import { NewsView } from './components/NewsView'
import { CosmeticsView } from './components/CosmeticsView'
import { PerformanceView } from './components/PerformanceView'
import { SettingsView } from './components/SettingsView'
import { AccountView } from './components/AccountView'
import { LogsView } from './components/LogsView'
import { UpdatesView } from './components/UpdatesView'

type Tab =
  | 'home'
  | 'news'
  | 'cosmetics'
  | 'performance'
  | 'settings'
  | 'accounts'
  | 'logs'
  | 'updates'

interface NewsItem {
  id: string
  title: string
  body: string
  date: string
  tag?: string
}

interface AuthStatus {
  configured: boolean
  clientId: string
  hasSession: boolean
  profileName?: string
  blocker: string | null
}

const NAV: { id: Tab; label: string; glyph: string }[] = [
  { id: 'home', label: 'Home', glyph: '▶' },
  { id: 'news', label: 'News', glyph: '✦' },
  { id: 'cosmetics', label: 'Cosmetics', glyph: '◇' },
  { id: 'performance', label: 'Performance', glyph: '⚡' },
  { id: 'accounts', label: 'Accounts', glyph: '◎' },
  { id: 'settings', label: 'Settings', glyph: '⚙' },
  { id: 'logs', label: 'Logs', glyph: '☰' },
  { id: 'updates', label: 'Updates', glyph: '↻' },
]

export default function App() {
  const [tab, setTab] = useState<Tab>('home')
  const [settings, setSettings] = useState<LauncherSettings | null>(null)
  const [news, setNews] = useState<NewsItem[]>([])
  const [progress, setProgress] = useState<ProgressEvent>({
    phase: 'idle',
    percent: 0,
    message: 'Ready',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [installComplete, setInstallComplete] = useState(false)
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null)
  const [paths, setPaths] = useState<{
    turboRoot: string
    gameDir: string
    modsDir: string
    logsDir: string
  } | null>(null)
  const [accounts, setAccounts] = useState<AccountEntry[]>([])
  const [activeAccountId, setActiveAccountId] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)

  const refresh = async () => {
    const [s, n, st, a, p, acc] = await Promise.all([
      window.turbo.getSettings(),
      window.turbo.getNews(),
      window.turbo.getInstallStatus(),
      window.turbo.getAuthStatus(),
      window.turbo.getPaths(),
      window.turbo.getAccounts(),
    ])
    setSettings(s)
    setNews(n)
    setInstallComplete(Boolean(st.complete))
    setAuthStatus(a)
    setPaths(p)
    setAccounts(acc.accounts)
    setActiveAccountId(acc.activeAccountId)
  }

  useEffect(() => {
    void refresh()
    const unsubscribe = window.turbo.onProgress((event) => {
      setProgress(event)
      if (event.phase === 'error') setError(event.detail || event.message)
    })
    return unsubscribe
  }, [])

  useEffect(() => {
    const onDoc = () => setMenuOpen(false)
    if (menuOpen) document.addEventListener('click', onDoc)
    return () => document.removeEventListener('click', onDoc)
  }, [menuOpen])

  const activeAccount = useMemo(
    () => accounts.find((a) => a.id === activeAccountId) || accounts[0],
    [accounts, activeAccountId],
  )

  const modeLabel = useMemo(() => {
    if (!settings || !activeAccount) return '…'
    if (activeAccount.type === 'offline' || settings.launchMode === 'offline') return 'Offline / Dev'
    return authStatus?.hasSession ? `Microsoft · ${authStatus.profileName}` : 'Microsoft (not signed in)'
  }, [settings, authStatus, activeAccount])

  const quickStatus = useMemo(() => {
    if (busy || (progress.phase !== 'idle' && progress.phase !== 'done' && progress.phase !== 'error')) {
      return { key: 'updating' as const, label: progress.percent > 0 ? `Updating ${progress.percent}%` : 'Updating' }
    }
    if (settings?.launchMode === 'offline') return { key: 'offline' as const, label: 'Offline' }
    if (installComplete) return { key: 'ready' as const, label: 'Ready' }
    return { key: 'ready' as const, label: 'Needs install' }
  }, [busy, progress, settings, installComplete])

  const onPlay = async () => {
    setBusy(true)
    setError(null)
    setProgress({ phase: 'launch', percent: 1, message: 'Starting…' })
    const result = await window.turbo.play()
    setBusy(false)
    if (!result.ok) {
      setError(result.error || 'Launch failed')
      return
    }
    setInstallComplete(true)
    setProgress({
      phase: 'done',
      percent: 100,
      message: 'Game running',
      detail: `${result.session.label} · pid ${result.pid}`,
    })
  }

  const onInstall = async () => {
    setBusy(true)
    setError(null)
    const result = await window.turbo.install()
    setBusy(false)
    if (!result.ok) {
      setError(result.error || 'Install failed')
      return
    }
    setInstallComplete(true)
    await refresh()
  }

  const onSaveSettings = async (partial: Partial<LauncherSettings>) => {
    const next = await window.turbo.saveSettings(partial)
    setSettings(next)
    setAccounts(next.accounts)
    setActiveAccountId(next.activeAccountId)
    const a = await window.turbo.getAuthStatus()
    setAuthStatus(a)
  }

  const onSwitchAccount = async (accountId: string) => {
    const next = await window.turbo.switchAccount(accountId)
    setSettings(next)
    setActiveAccountId(next.activeAccountId)
    setAccounts(next.accounts)
    setMenuOpen(false)
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <span className="mark">Turbo</span>
          <span className="sub">Launcher</span>
        </div>
        <nav className="sidebar-nav">
          {NAV.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${tab === item.id ? 'active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              <span className="glyph">{item.glyph}</span>
              <span className="label">{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">Forge 1.8.9</div>
      </aside>

      <header className="topbar">
        <div className="topbar-left">
          <span className={`status-chip ${quickStatus.key}`}>
            <span className="dot" />
            {quickStatus.label}
          </span>
          <span className="version-pill">Turbo 1.8.9</span>
        </div>
        <div className="topbar-right">
          <div className="friends-pill" title="Friends list coming later">
            Friends <strong>0</strong> online
          </div>
          <div className="account-switcher" onClick={(e) => e.stopPropagation()}>
            <button
              className="account-btn"
              onClick={() => setMenuOpen((v) => !v)}
              aria-haspopup="listbox"
              aria-expanded={menuOpen}
            >
              <span className="avatar">{(activeAccount?.username || '?').slice(0, 1).toUpperCase()}</span>
              <span className="account-meta">
                <span className="name">{activeAccount?.username || 'Player'}</span>
                <span className="kind">{activeAccount?.type === 'microsoft' ? 'Microsoft' : 'Offline'}</span>
              </span>
            </button>
            {menuOpen && (
              <div className="account-menu" role="listbox">
                <div className="menu-note">Accounts</div>
                {accounts.map((account) => (
                  <button
                    key={account.id}
                    className={account.id === activeAccountId ? 'active' : ''}
                    onClick={() => void onSwitchAccount(account.id)}
                  >
                    <span className="avatar">{account.username.slice(0, 1).toUpperCase()}</span>
                    <span className="account-meta">
                      <span className="name">{account.username}</span>
                      <span className="kind">{account.type}</span>
                    </span>
                  </button>
                ))}
                <button onClick={() => { setTab('accounts'); setMenuOpen(false) }}>Manage accounts…</button>
              </div>
            )}
          </div>
          <div className="window-controls">
            <button type="button" title="Minimize" onClick={() => void window.turbo.windowMinimize()}>
              –
            </button>
            <button type="button" className="close" title="Close" onClick={() => void window.turbo.windowClose()}>
              ×
            </button>
          </div>
        </div>
      </header>

      <div className="content">
        {tab === 'home' && settings && (
          <HomeView
            settings={settings}
            progress={progress}
            news={news}
            busy={busy}
            error={error}
            installComplete={installComplete}
            modeLabel={modeLabel}
            paths={paths}
            username={activeAccount?.username || settings.offlineUsername}
            onPlay={onPlay}
            onInstall={onInstall}
            onOpenMods={() => void window.turbo.openModsFolder()}
            onOpenNews={() => setTab('news')}
          />
        )}
        {tab === 'news' && <NewsView news={news} />}
        {tab === 'cosmetics' && <CosmeticsView />}
        {tab === 'performance' && <PerformanceView />}
        {tab === 'settings' && settings && (
          <SettingsView settings={settings} paths={paths} onSave={onSaveSettings} />
        )}
        {tab === 'accounts' && settings && (
          <AccountView
            settings={settings}
            authStatus={authStatus}
            accounts={accounts}
            activeAccountId={activeAccountId}
            onSave={onSaveSettings}
            onRefresh={refresh}
            onSwitch={onSwitchAccount}
          />
        )}
        {tab === 'logs' && <LogsView />}
        {tab === 'updates' && <UpdatesView />}
      </div>
    </div>
  )
}
