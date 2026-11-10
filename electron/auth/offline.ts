import { createHash } from 'node:crypto'

/** Offline-mode UUID matching Minecraft's legacy offline UUID scheme. */
export function offlineUuid(username: string): string {
  const hash = createHash('md5')
    .update(`OfflinePlayer:${username}`)
    .digest()
  hash[6] = (hash[6]! & 0x0f) | 0x30
  hash[8] = (hash[8]! & 0x3f) | 0x80
  const hex = hash.toString('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export interface Session {
  username: string
  uuid: string
  accessToken: string
  type: 'offline' | 'microsoft'
  label: string
}

export function createOfflineSession(username: string): Session {
  const clean = username.replace(/[^A-Za-z0-9_]/g, '').slice(0, 16) || 'TurboDev'
  return {
    username: clean,
    uuid: offlineUuid(clean),
    accessToken: '0',
    type: 'offline',
    label: 'Offline / Dev (no Microsoft auth)',
  }
}
