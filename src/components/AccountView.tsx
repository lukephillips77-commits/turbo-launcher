import { useState } from 'react'
import type { AccountEntry, LauncherSettings } from '../../electron/settings'

interface AuthStatus {
  configured: boolean
  clientId: string
  hasSession: boolean
  profileName?: string
  blocker: string | null
}

interface Props {
  settings: LauncherSettings
  authStatus: AuthStatus | null
  accounts: AccountEntry[]
  activeAccountId: string
  onSave: (partial: Partial<LauncherSettings>) => Promise<void>
  onRefresh: () => Promise<void>
  onSwitch: (accountId: string) => Promise<void>
}

export function AccountView({
  settings,
  authStatus,
  accounts,
  activeAccountId,
  onSave,
  onRefresh,
  onSwitch,
}: Props) {
  const [clientId, setClientId] = useState(settings.azureClientId)
  const [device, setDevice] = useState<{
    userCode: string
    verificationUri: string
    message: string
    deviceCode: string
  } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)

  const saveClientId = async () => {
    await onSave({ azureClientId: clientId.trim() })
    await onRefresh()
    setNote('Azure client ID saved. Use your own app registration — never another launcher’s ID.')
  }

  const startDevice = async () => {
    setBusy(true)
    setError(null)
    setNote(null)
    if (clientId.trim() !== settings.azureClientId) {
      await onSave({ azureClientId: clientId.trim() })
    }
    const res = await window.turbo.msStartDeviceCode()
    setBusy(false)
    if (!res.ok) {
      setError(res.error || 'Failed to start device code')
      return
    }
    setDevice(res.start)
    void poll(res.start.deviceCode, res.start.interval || 5)
  }

  const poll = async (deviceCode: string, intervalSec: number) => {
    const tick = async (): Promise<void> => {
      const res = await window.turbo.msPollDeviceCode(deviceCode)
      if (res.ok) {
        setNote(`Signed in as ${res.profile?.name}`)
        setDevice(null)
        await onRefresh()
        return
      }
      if (res.pending) {
        setTimeout(() => void tick(), Math.max(intervalSec, 3) * 1000)
        return
      }
      setError(res.error || 'Sign-in failed')
      setDevice(null)
    }
    await tick()
  }

  const startPkce = async () => {
    setBusy(true)
    setError(null)
    const res = await window.turbo.msStartPkce()
    setBusy(false)
    if (!res.ok) {
      setError(res.error || 'PKCE start failed')
      return
    }
    setNote(res.note || 'Browser opened for PKCE sign-in.')
  }

  const logout = async () => {
    await window.turbo.msLogout()
    await onRefresh()
    setNote('Signed out')
  }

  return (
    <div className="account-view">
      <div className="panel" style={{ maxWidth: 920, marginBottom: 18 }}>
        <h2>Accounts</h2>
        <div className="news-list">
          {accounts.map((account) => (
            <div key={account.id} className="news-item" style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <div className="news-date">{account.type === 'offline' ? 'Offline / Dev' : 'Microsoft'}</div>
                <h3>{account.username}</h3>
              </div>
              <div className="actions" style={{ marginTop: 0 }}>
                {account.id === activeAccountId ? (
                  <span style={{ color: 'var(--ok)', alignSelf: 'center' }}>Active</span>
                ) : (
                  <button className="btn" onClick={() => void onSwitch(account.id)}>
                    Use
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="form-grid">
        <div className="field full">
          <label>Azure application (client) ID</label>
          <input
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            placeholder="Your Azure app client ID"
          />
        </div>
      </div>

      <div className="actions">
        <button className="btn primary" disabled={busy} onClick={() => void saveClientId()}>
          Save client ID
        </button>
        <button className="btn" disabled={busy} onClick={() => void startDevice()}>
          Sign in (device code)
        </button>
        <button className="btn" disabled={busy} onClick={() => void startPkce()}>
          Sign in (PKCE)
        </button>
        {authStatus?.hasSession && (
          <button className="btn ghost" onClick={() => void logout()}>
            Sign out
          </button>
        )}
      </div>

      {device && (
        <div className="panel" style={{ marginTop: 18, maxWidth: 920 }}>
          <h2>Device code</h2>
          <p className="status-line">Code: {device.userCode}</p>
          <p className="status-detail">{device.message}</p>
          <div className="actions">
            <button className="btn primary" onClick={() => void window.turbo.openExternal(device.verificationUri)}>
              Open {device.verificationUri}
            </button>
          </div>
        </div>
      )}

      {authStatus?.hasSession && (
        <p style={{ marginTop: 16 }}>
          Signed in as <strong>{authStatus.profileName}</strong>
        </p>
      )}
      {note && <p style={{ marginTop: 12, color: 'var(--ok)' }}>{note}</p>}
      {error && <div className="error-text">{error}</div>}

      <div className="callout">
        <strong>Microsoft / Mojang blocker:</strong> online play needs (1) your own Azure AD public client,
        and (2) Mojang Minecraft Services API approval for that app. Until then, use{' '}
        <strong>Offline / Dev</strong>. Tokens are stored with Electron <code>safeStorage</code> (macOS
        Keychain). Do not reuse another launcher’s client ID.
      </div>
    </div>
  )
}
