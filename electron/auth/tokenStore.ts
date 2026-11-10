import fs from 'node:fs'
import { safeStorage } from 'electron'
import { getAuthStorePath, ensureDirs } from '../paths'

export interface StoredMicrosoftTokens {
  accessToken: string
  refreshToken?: string
  expiresAt?: number
  xboxToken?: string
  minecraftToken?: string
  profile?: {
    id: string
    name: string
  }
}

export function saveTokens(tokens: StoredMicrosoftTokens): void {
  ensureDirs()
  const json = JSON.stringify(tokens)
  if (safeStorage.isEncryptionAvailable()) {
    const encrypted = safeStorage.encryptString(json)
    fs.writeFileSync(getAuthStorePath(), encrypted)
  } else {
    // Fallback (dev): still mark clearly; prefer OS keychain via safeStorage in production
    fs.writeFileSync(`${getAuthStorePath()}.json`, json, 'utf8')
  }
}

export function loadTokens(): StoredMicrosoftTokens | null {
  ensureDirs()
  const encPath = getAuthStorePath()
  const plainPath = `${encPath}.json`
  try {
    if (fs.existsSync(encPath) && safeStorage.isEncryptionAvailable()) {
      const buf = fs.readFileSync(encPath)
      const json = safeStorage.decryptString(buf)
      return JSON.parse(json) as StoredMicrosoftTokens
    }
    if (fs.existsSync(plainPath)) {
      return JSON.parse(fs.readFileSync(plainPath, 'utf8')) as StoredMicrosoftTokens
    }
  } catch {
    return null
  }
  return null
}

export function clearTokens(): void {
  const encPath = getAuthStorePath()
  fs.rmSync(encPath, { force: true })
  fs.rmSync(`${encPath}.json`, { force: true })
}
