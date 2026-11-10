import fs from 'node:fs'
import { randomUUID } from 'node:crypto'
import { getGameDir, getSettingsPath, ensureDirs } from './paths'

export type LaunchMode = 'offline' | 'microsoft'

export interface AccountEntry {
  id: string
  type: 'offline' | 'microsoft'
  username: string
  uuid?: string
}

export interface LauncherSettings {
  ramMb: number
  javaArgs: string
  gameDir: string
  launchMode: LaunchMode
  offlineUsername: string
  azureClientId: string
  azureTenant: string
  windowWidth: number
  windowHeight: number
  resolutionWidth: number
  resolutionHeight: number
  closeOnLaunch: boolean
  keepLauncherOpen: boolean
  accounts: AccountEntry[]
  activeAccountId: string
}

export const DEFAULT_SETTINGS: LauncherSettings = {
  ramMb: 2048,
  javaArgs: '-XX:+UseG1GC',
  gameDir: '',
  launchMode: 'offline',
  offlineUsername: 'TurboDev',
  azureClientId: '',
  azureTenant: 'consumers',
  windowWidth: 1280,
  windowHeight: 800,
  resolutionWidth: 1280,
  resolutionHeight: 720,
  closeOnLaunch: false,
  keepLauncherOpen: true,
  accounts: [],
  activeAccountId: '',
}

function sanitizeUsername(name: string): string {
  return (name || 'TurboDev').replace(/[^A-Za-z0-9_]/g, '').slice(0, 16) || 'TurboDev'
}

function ensureAccounts(settings: LauncherSettings): LauncherSettings {
  const accounts = [...(settings.accounts || [])]
  const offlineName = sanitizeUsername(settings.offlineUsername)

  let offline = accounts.find((a) => a.type === 'offline')
  if (!offline) {
    offline = { id: randomUUID(), type: 'offline', username: offlineName }
    accounts.unshift(offline)
  } else {
    offline.username = offlineName
  }

  const activeAccountId =
    accounts.some((a) => a.id === settings.activeAccountId)
      ? settings.activeAccountId
      : offline.id

  const active = accounts.find((a) => a.id === activeAccountId) || offline
  const launchMode: LaunchMode = active.type === 'microsoft' ? 'microsoft' : 'offline'

  return {
    ...settings,
    offlineUsername: offlineName,
    accounts,
    activeAccountId,
    launchMode,
  }
}

export function loadSettings(): LauncherSettings {
  ensureDirs()
  const file = getSettingsPath()
  if (!fs.existsSync(file)) {
    const initial = ensureAccounts({ ...DEFAULT_SETTINGS, gameDir: getGameDir() })
    saveSettings(initial)
    return initial
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<LauncherSettings>
    return ensureAccounts({
      ...DEFAULT_SETTINGS,
      ...parsed,
      gameDir: parsed.gameDir?.trim() ? parsed.gameDir : getGameDir(),
      accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
    })
  } catch {
    const fallback = ensureAccounts({ ...DEFAULT_SETTINGS, gameDir: getGameDir() })
    saveSettings(fallback)
    return fallback
  }
}

export function saveSettings(settings: LauncherSettings): LauncherSettings {
  ensureDirs(settings.gameDir)
  const next = ensureAccounts({
    ...DEFAULT_SETTINGS,
    ...settings,
    ramMb: Math.min(16384, Math.max(512, Math.round(settings.ramMb || DEFAULT_SETTINGS.ramMb))),
    resolutionWidth: Math.min(7680, Math.max(640, Math.round(settings.resolutionWidth || 1280))),
    resolutionHeight: Math.min(4320, Math.max(480, Math.round(settings.resolutionHeight || 720))),
    closeOnLaunch: Boolean(settings.closeOnLaunch),
    keepLauncherOpen: settings.closeOnLaunch ? false : settings.keepLauncherOpen !== false,
    offlineUsername: sanitizeUsername(settings.offlineUsername),
  })
  fs.writeFileSync(getSettingsPath(), JSON.stringify(next, null, 2), 'utf8')
  return next
}

export function upsertMicrosoftAccount(username: string, uuid?: string): LauncherSettings {
  const current = loadSettings()
  const accounts = [...current.accounts]
  const existing = accounts.find((a) => a.type === 'microsoft' && a.username === username)
  if (existing) {
    existing.uuid = uuid || existing.uuid
    return saveSettings({ ...current, accounts, activeAccountId: existing.id, launchMode: 'microsoft' })
  }
  const entry: AccountEntry = { id: randomUUID(), type: 'microsoft', username, uuid }
  accounts.push(entry)
  return saveSettings({ ...current, accounts, activeAccountId: entry.id, launchMode: 'microsoft' })
}

export function removeAccount(accountId: string): LauncherSettings {
  const current = loadSettings()
  const accounts = current.accounts.filter((a) => a.id !== accountId || a.type === 'offline')
  return saveSettings({ ...current, accounts })
}
