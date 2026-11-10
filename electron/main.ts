import {
  app,
  BrowserWindow,
  ipcMain,
  shell,
} from 'electron'
import path from 'node:path'
import fs from 'node:fs'
import { ensureDirs, getTurboRoot, getLogsDir, getGameDir } from './paths'
import {
  loadSettings,
  saveSettings,
  upsertMicrosoftAccount,
  removeAccount,
  type LauncherSettings,
} from './settings'
import { getInstallStatus, runInstallPipeline } from './install/pipeline'
import { launchGame, stopGame, getRunningPid } from './launch/game'
import type { ProgressEvent } from './progress'
import {
  buildPkceAuthorizeUrl,
  createPkcePair,
  getAuthStatus,
  logoutMicrosoft,
  pollDeviceCode,
  startDeviceCodeFlow,
} from './auth/microsoft'
import { resolveTurboClientJar } from './paths'

let mainWindow: BrowserWindow | null = null

function sendProgress(event: ProgressEvent) {
  mainWindow?.webContents.send('progress', event)
}

function logProgress(event: ProgressEvent) {
  const detail = event.detail ? ` — ${event.detail}` : ''
  console.log(`[${event.phase}] ${event.percent}% ${event.message}${detail}`)
  sendProgress(event)
}

function resourceCandidates(fileName: string): string[] {
  return [
    path.join(process.resourcesPath, 'resources', fileName),
    path.join(__dirname, '../resources', fileName),
    path.join(app.getAppPath(), 'resources', fileName),
    path.join(process.cwd(), 'resources', fileName),
  ]
}

function readJsonResource<T>(fileName: string, fallback: T): T {
  for (const p of resourceCandidates(fileName)) {
    if (fs.existsSync(p)) {
      try {
        return JSON.parse(fs.readFileSync(p, 'utf8')) as T
      } catch {
        /* try next */
      }
    }
  }
  return fallback
}

function createWindow() {
  const settings = loadSettings()
  mainWindow = new BrowserWindow({
    width: settings.windowWidth || 1280,
    height: settings.windowHeight || 800,
    minWidth: 1040,
    minHeight: 680,
    title: 'Turbo Launcher',
    backgroundColor: '#070707',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 18 },
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL)
  } else {
    mainWindow.loadFile(path.join(__dirname, '../out/index.html'))
  }

  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

function registerIpc() {
  ipcMain.handle('get-settings', () => loadSettings())
  ipcMain.handle('save-settings', (_e, partial: Partial<LauncherSettings>) => {
    const next = saveSettings({ ...loadSettings(), ...partial })
    ensureDirs(next.gameDir)
    return next
  })

  ipcMain.handle('get-install-status', () => getInstallStatus())
  ipcMain.handle('get-auth-status', () => getAuthStatus())
  ipcMain.handle('get-news', () => readJsonResource('news.json', []))
  ipcMain.handle('get-changelog', () => readJsonResource('changelog.json', []))

  ipcMain.handle('get-paths', () => {
    const settings = loadSettings()
    const gameDir = settings.gameDir || getGameDir()
    return {
      turboRoot: getTurboRoot(),
      gameDir,
      modsDir: path.join(gameDir, 'mods'),
      logsDir: getLogsDir(),
    }
  })

  ipcMain.handle('get-accounts', () => {
    const settings = loadSettings()
    return {
      accounts: settings.accounts,
      activeAccountId: settings.activeAccountId,
    }
  })

  ipcMain.handle('switch-account', (_e, accountId: string) => {
    const settings = loadSettings()
    const account = settings.accounts.find((a) => a.id === accountId)
    if (!account) return settings
    return saveSettings({
      ...settings,
      activeAccountId: accountId,
      launchMode: account.type === 'microsoft' ? 'microsoft' : 'offline',
      offlineUsername: account.type === 'offline' ? account.username : settings.offlineUsername,
    })
  })

  ipcMain.handle('remove-account', (_e, accountId: string) => removeAccount(accountId))

  ipcMain.handle('get-last-log', () => {
    const logsDir = getLogsDir()
    if (!fs.existsSync(logsDir)) return { path: null, content: '' }
    const files = fs
      .readdirSync(logsDir)
      .filter((f) => f.startsWith('game-') && f.endsWith('.log'))
      .map((f) => ({ name: f, mtime: fs.statSync(path.join(logsDir, f)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime)
    if (files.length === 0) return { path: null, content: 'No launch logs yet. Hit Play to generate one.' }
    const full = path.join(logsDir, files[0].name)
    const raw = fs.readFileSync(full, 'utf8')
    const trimmed = raw.length > 120_000 ? raw.slice(-120_000) : raw
    return { path: full, content: trimmed }
  })

  ipcMain.handle('check-updates', async () => {
    const jar = resolveTurboClientJar()
    const pkgVersion = app.getVersion()
    return {
      launcher: {
        current: pkgVersion,
        latest: pkgVersion,
        status: 'up_to_date' as const,
        note: 'Launcher self-update channel is not configured yet.',
      },
      client: {
        present: Boolean(jar),
        path: jar,
        status: jar ? ('ready' as const) : ('missing' as const),
        note: jar
          ? 'Local Turbo Client jar found for install pipeline.'
          : 'Build turbo-client (or ship a jar) so Play can copy the mod.',
      },
      checkedAt: new Date().toISOString(),
    }
  })

  ipcMain.handle('get-versions', () => ({
    selectedId: 'turbo-1.8.9',
    versions: [
      {
        id: 'turbo-1.8.9',
        label: 'Turbo 1.8.9',
        subtitle: 'Forge 11.15.1.2318 · recommended',
        locked: false,
      },
      {
        id: 'coming-soon',
        label: 'More versions soon',
        subtitle: 'Additional profiles will appear here',
        locked: true,
      },
    ],
  }))

  ipcMain.handle('install', async () => {
    try {
      const result = await runInstallPipeline(sendProgress)
      return { ok: true, result }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      sendProgress({ phase: 'error', percent: 0, message: 'Install failed', detail: message })
      return { ok: false, error: message }
    }
  })

  ipcMain.handle('play', async () => {
    try {
      const status = getInstallStatus()
      if (!status.complete) {
        const installed = await runInstallPipeline(sendProgress)
        if (!installed) throw new Error('Install failed')
      }
      const launched = await launchGame(sendProgress)
      const settings = loadSettings()
      if (settings.closeOnLaunch && !settings.keepLauncherOpen) {
        setTimeout(() => {
          mainWindow?.hide()
        }, 800)
      }
      return {
        ok: true,
        pid: launched.pid,
        session: launched.session,
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      sendProgress({ phase: 'error', percent: 0, message: 'Launch failed', detail: message })
      return { ok: false, error: message }
    }
  })

  ipcMain.handle('stop-game', () => stopGame())
  ipcMain.handle('get-running-pid', () => getRunningPid())

  ipcMain.handle('ms-start-device-code', async () => {
    try {
      const start = await startDeviceCodeFlow()
      return { ok: true, start }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('ms-poll-device-code', async (_e, deviceCode: string) => {
    try {
      const tokens = await pollDeviceCode(deviceCode)
      if (tokens.profile?.name) {
        upsertMicrosoftAccount(tokens.profile.name, tokens.profile.id)
      }
      return { ok: true, profile: tokens.profile }
    } catch (err) {
      const e = err as Error & { code?: string }
      if (e.code === 'authorization_pending' || e.code === 'slow_down' || e.message === 'authorization_pending') {
        return { ok: false, pending: true, error: e.message }
      }
      return { ok: false, pending: false, error: e.message }
    }
  })

  ipcMain.handle('ms-start-pkce', async () => {
    try {
      const pair = createPkcePair()
      const state = createPkcePair().verifier
      const redirectUri = 'http://127.0.0.1:19898/callback'
      const url = buildPkceAuthorizeUrl(redirectUri, pair.challenge, state)
      await shell.openExternal(url)
      return {
        ok: true,
        url,
        note: 'Complete sign-in in the browser. PKCE code exchange needs a local redirect listener once your Azure app redirect URI is set.',
      }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('ms-logout', () => {
    logoutMicrosoft()
    return getAuthStatus()
  })

  ipcMain.handle('open-path', async (_e, target: string) => {
    await shell.openPath(target)
  })

  ipcMain.handle('open-mods-folder', async () => {
    const settings = loadSettings()
    const mods = path.join(settings.gameDir || getGameDir(), 'mods')
    fs.mkdirSync(mods, { recursive: true })
    await shell.openPath(mods)
    return mods
  })

  ipcMain.handle('open-external', async (_e, url: string) => {
    await shell.openExternal(url)
  })

  ipcMain.handle('window-minimize', () => {
    mainWindow?.minimize()
  })

  ipcMain.handle('window-close', () => {
    mainWindow?.close()
  })
}

const cliInstall = process.argv.includes('--install')
const cliLaunch = process.argv.includes('--launch-offline')

app.setName('Turbo Launcher')

app.whenReady().then(async () => {
  ensureDirs()
  loadSettings()

  if (cliInstall || cliLaunch) {
    try {
      if (cliInstall || !getInstallStatus().complete) {
        console.log('Running install pipeline…')
        await runInstallPipeline(logProgress)
      }
      if (cliLaunch) {
        const settings = loadSettings()
        saveSettings({ ...settings, launchMode: 'offline' })
        console.log('Launching offline/dev…')
        const result = await launchGame(logProgress)
        console.log(`Started pid=${result.pid} user=${result.session.username}`)
        // Keep Electron alive until the game exits so stdio pipes stay open.
        const timer = setInterval(() => {
          if (!getRunningPid()) {
            clearInterval(timer)
            app.quit()
          }
        }, 1500)
        return
      }
      app.quit()
      return
    } catch (err) {
      console.error(err)
      app.exit(1)
      return
    }
  }

  registerIpc()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
