import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  record: null as { storage_path: string; expires_at: string } | null,
  sign: vi.fn(),
  rate: vi.fn(),
}))

vi.mock('../server/supabase.js', () => ({
  adminClient: () => ({
    from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: mocks.record, error: null }) }) }) }) }),
    storage: { from: () => ({ createSignedUrl: mocks.sign }) },
  }),
  consumeRateLimit: mocks.rate,
  photoBucket: () => 'test-photos',
}))

import photos from '../api/photos'

const NOW = Date.UTC(2026, 10, 30, 0, 0, 0)
const TOKEN = 'a'.repeat(43)
const request = () => new Request(`https://photo.example.com/api/photos?token=${TOKEN}`)
const signed = (expiresInSeconds: number) => {
  const payload = Buffer.from(JSON.stringify({ exp: NOW / 1000 + expiresInSeconds })).toString('base64url')
  return { data: { signedUrl: `https://storage.example.com/photo.png?token=header.${payload}.signature` }, error: null }
}

describe('public download API expiration', () => {
  beforeEach(() => {
    vi.stubEnv('SESSION_SECRET', 'test-secret-with-at-least-thirty-two-characters')
    vi.stubEnv('PUBLIC_SITE_URL', 'https://photo.example.com')
    vi.spyOn(Date, 'now').mockReturnValue(NOW)
    mocks.record = null
    mocks.sign.mockReset()
    mocks.rate.mockReset()
  })
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs() })

  it('blocks missing and exactly-expired photos without signing a storage URL', async () => {
    expect((await photos.fetch(request())).status).toBe(410)
    mocks.record = { storage_path: 'photo.png', expires_at: new Date(NOW).toISOString() }
    expect((await photos.fetch(request())).status).toBe(410)
    expect(mocks.sign).not.toHaveBeenCalled()
  })

  it('returns a no-store capability only within the remaining lifetime', async () => {
    mocks.record = { storage_path: 'photo.png', expires_at: new Date(NOW + 10000).toISOString() }
    mocks.sign.mockResolvedValue(signed(10))
    const response = await photos.fetch(request())
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toContain('no-store')
    expect(await response.json()).toMatchObject({ expiresAt: mocks.record.expires_at })
    expect(mocks.sign).toHaveBeenCalledWith('photo.png', 10, { download: 'YCC-PHOTO-4x6.png' })
  })

  it('re-signs with less time when the storage signing clock is ahead', async () => {
    mocks.record = { storage_path: 'photo.png', expires_at: new Date(NOW + 10000).toISOString() }
    mocks.sign.mockResolvedValueOnce(signed(12)).mockResolvedValueOnce(signed(9))
    expect((await photos.fetch(request())).status).toBe(200)
    expect(mocks.sign).toHaveBeenNthCalledWith(2, 'photo.png', 7, { download: 'YCC-PHOTO-4x6.png' })
  })

  it('never returns an overlong signed URL if a safe lifetime is unavailable', async () => {
    mocks.record = { storage_path: 'photo.png', expires_at: new Date(NOW + 10000).toISOString() }
    mocks.sign.mockResolvedValue(signed(60))
    const response = await photos.fetch(request())
    expect(response.status).toBe(410)
    expect(await response.json()).not.toHaveProperty('imageUrl')
  })

  it('rejects unauthenticated uploads before reading the image stream', async () => {
    const response = await photos.fetch(new Request('https://photo.example.com/api/photos', {
      method: 'POST', headers: { origin: 'https://photo.example.com', 'Content-Type': 'image/png' }, body: 'private-image-data',
    }))
    expect(response.status).toBe(401)
    expect(mocks.rate).not.toHaveBeenCalled()
  })
})
