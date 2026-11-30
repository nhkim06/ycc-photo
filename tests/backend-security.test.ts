import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { assertSameOrigin, constantEqual, createSession, downloadToken, remainingSignedSeconds, retentionSeconds, sha256, signedUrlExpiry, verifySession } from '../server/security'
import type { VercelRequest } from '../server/http'

describe('server photo capability and kiosk security', () => {
  beforeEach(() => {
    vi.stubEnv('SESSION_SECRET', 'test-secret-with-at-least-thirty-two-characters')
    vi.stubEnv('PUBLIC_SITE_URL', 'https://photo.example.com')
  })
  afterEach(() => vi.unstubAllEnvs())

  it('rejects forged and expired kiosk cookies', () => {
    const now = Date.UTC(2026, 10, 30)
    const cookie = createSession(now)
    expect(verifySession(cookie, now)?.sid).toHaveLength(32)
    expect(verifySession(`${cookie}x`, now)).toBeNull()
    expect(verifySession(cookie, now + 12 * 60 * 60 * 1000)).toBeNull()
    expect(verifySession('broken')).toBeNull()
  })

  it('requires the configured exact origin for a state-changing request', () => {
    expect(() => assertSameOrigin({ headers: { origin: 'https://photo.example.com' } } as VercelRequest)).not.toThrow()
    expect(() => assertSameOrigin({ headers: { origin: 'https://photo.example.com.attacker.test' } } as VercelRequest)).toThrow()
    expect(() => assertSameOrigin({ headers: {} } as VercelRequest)).toThrow()
  })

  it('creates stable high-entropy retry tokens scoped to the exact composite', () => {
    const first = downloadToken('550e8400-e29b-41d4-a716-446655440000', sha256('first composite'))
    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(first).toEqual(downloadToken('550e8400-e29b-41d4-a716-446655440000', sha256('first composite')))
    expect(first).not.toEqual(downloadToken('550e8400-e29b-41d4-a716-446655440000', sha256('different composite')))
    expect(constantEqual(first, first)).toBe(true)
    expect(constantEqual(first, '')).toBe(false)
  })

  it('never signs past the photo expiry, including the fractional-second boundary', () => {
    const now = Date.UTC(2026, 10, 30)
    expect(remainingSignedSeconds(new Date(now + 86400000).toISOString(), now)).toBe(60)
    expect(remainingSignedSeconds(new Date(now + 2999).toISOString(), now)).toBe(2)
    expect(remainingSignedSeconds(new Date(now + 999).toISOString(), now)).toBe(0)
    expect(remainingSignedSeconds(new Date(now).toISOString(), now)).toBe(0)
    expect(remainingSignedSeconds(new Date(now - 1).toISOString(), now)).toBe(0)
  })

  it('defaults to 24 hours and prevents extending retention', () => {
    vi.stubEnv('PHOTO_RETENTION_SECONDS', '')
    expect(retentionSeconds()).toBe(86400)
    vi.stubEnv('PHOTO_RETENTION_SECONDS', '60')
    expect(retentionSeconds()).toBe(60)
    vi.stubEnv('PHOTO_RETENTION_SECONDS', '86401')
    expect(() => retentionSeconds()).toThrow()
  })

  it('checks the actual Storage token expiry so slow signing cannot extend retention', () => {
    const payload = Buffer.from(JSON.stringify({ exp: 1795996800 })).toString('base64url')
    expect(signedUrlExpiry(`https://storage.example.com/file.png?token=header.${payload}.signature`)).toBe(1795996800000)
    expect(signedUrlExpiry('https://storage.example.com/file.png?token=invalid')).toBeNull()
  })
})
