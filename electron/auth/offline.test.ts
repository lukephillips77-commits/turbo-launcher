import { describe, expect, it } from 'vitest'
import { createOfflineSession, offlineUuid } from './offline'

describe('offlineUuid', () => {
  it('returns a dashed UUID', () => {
    const id = offlineUuid('TurboDev')
    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-3[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    )
  })

  it('is stable for the same username', () => {
    expect(offlineUuid('Steve')).toBe(offlineUuid('Steve'))
  })
})

describe('createOfflineSession', () => {
  it('sanitizes username and marks offline', () => {
    const s = createOfflineSession('Turbo Dev!!')
    expect(s.username).toBe('TurboDev')
    expect(s.type).toBe('offline')
    expect(s.accessToken).toBe('0')
    expect(s.label).toContain('Offline')
  })
})
