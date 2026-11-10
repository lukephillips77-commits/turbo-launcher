import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { app } from 'electron'

/** Isolated from the user's real Minecraft launcher data. */
export function getTurboRoot(): string {
  return path.join(app.getPath('home'), 'Library', 'Application Support', 'TurboLauncher')
}

export function getGameDir(custom?: string): string {
  return custom && custom.trim().length > 0
    ? custom
    : path.join(getTurboRoot(), 'minecraft')
}

export function getJavaDir(): string {
  return path.join(getTurboRoot(), 'runtime', 'java8-x64')
}

export function getCacheDir(): string {
  return path.join(getTurboRoot(), 'cache')
}

export function getSettingsPath(): string {
  return path.join(getTurboRoot(), 'settings.json')
}

export function getInstallMetaPath(): string {
  return path.join(getTurboRoot(), 'install-meta.json')
}

export function getAuthStorePath(): string {
  return path.join(getTurboRoot(), 'auth.enc')
}

export function getLogsDir(): string {
  return path.join(getTurboRoot(), 'logs')
}

/** Prefer release jar, fall back to -dev. Never edit turbo-client. */
export function resolveTurboClientJar(): string | null {
  const candidates = [
    path.resolve(__dirname, '..', '..', 'turbo-client', 'build', 'libs', 'TurboClient-0.1.0.jar'),
    path.resolve(process.cwd(), '..', 'turbo-client', 'build', 'libs', 'TurboClient-0.1.0.jar'),
    path.resolve(__dirname, '..', '..', 'turbo-client', 'build', 'libs', 'TurboClient-0.1.0-dev.jar'),
    path.resolve(process.cwd(), '..', 'turbo-client', 'build', 'libs', 'TurboClient-0.1.0-dev.jar'),
  ]
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate
  }
  return null
}

export function ensureDirs(gameDir?: string): void {
  const dirs = [
    getTurboRoot(),
    getJavaDir(),
    getCacheDir(),
    getLogsDir(),
    getGameDir(gameDir),
    path.join(getGameDir(gameDir), 'mods'),
    path.join(getGameDir(gameDir), 'versions'),
    path.join(getGameDir(gameDir), 'libraries'),
    path.join(getGameDir(gameDir), 'assets'),
  ]
  for (const dir of dirs) {
    fs.mkdirSync(dir, { recursive: true })
  }
}

export function isAppleSilicon(): boolean {
  return process.platform === 'darwin' && os.arch() === 'arm64'
}
