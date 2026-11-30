import { deflateSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  rows: new Map<string, Record<string, string | null>>(),
  objects: new Set<string>(),
  upload: vi.fn(),
  rate: vi.fn(),
  failNextFinalize: false,
  finalizations: 0,
}))

vi.mock('../server/supabase.js', () => ({
  adminClient: () => ({
    from: () => ({
      insert: async (row: Record<string, string>) => {
        if (state.rows.has(row.idempotency_key!)) return { error: { code: '23505' } }
        state.rows.set(row.idempotency_key!, { ...row, created_at: new Date().toISOString(), expires_at: null })
        return { error: null }
      },
      select: () => {
        const filters: [string, string][] = []
        const query = {
          eq(key: string, value: string) { filters.push([key, value]); return query },
          async single() {
            const row = [...state.rows.values()].find(value => filters.every(([key, wanted]) => value[key] === wanted))
            return { data: row ? { ...row } : null, error: row ? null : { code: 'PGRST116' } }
          },
        }
        return query
      },
      update: (changes: Record<string, string>) => ({
        eq: (_key: string, id: string) => ({
          eq: async (_statusKey: string, expectedStatus: string) => {
            if (state.failNextFinalize) { state.failNextFinalize = false; return { error: { code: 'unavailable' } } }
            const row = [...state.rows.values()].find(value => value.id === id && value.status === expectedStatus)
            if (row) { Object.assign(row, changes); state.finalizations++ }
            return { error: null }
          },
        }),
      }),
    }),
    storage: { from: () => ({ upload: state.upload }) },
  }),
  consumeRateLimit: state.rate,
  photoBucket: () => 'test-photos',
}))

import photos from '../api/photos'
import { COOKIE_NAME, createSession } from '../server/security'
import { crc32 } from '../server/png'

function pngChunk(name: string, data: Buffer) {
  const payload = Buffer.concat([Buffer.from(name), data])
  const header = Buffer.alloc(4)
  header.writeUInt32BE(data.length)
  const checksum = Buffer.alloc(4)
  checksum.writeUInt32BE(crc32(payload))
  return Buffer.concat([header, payload, checksum])
}

function composite(shade = 0) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(1200)
  ihdr.writeUInt32BE(1800, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const raster = Buffer.alloc((1200 * 4 + 1) * 1800, shade)
  for (let row = 0; row < 1800; row++) raster[row * (1200 * 4 + 1)] = 0
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr), pngChunk('IDAT', deflateSync(raster)), pngChunk('IEND', Buffer.alloc(0)),
  ])
}

const KEY = '550e8400-e29b-41d4-a716-446655440000'
const image = composite()
let cookie: string
function upload(body = image) {
  return photos.fetch(new Request('https://photo.example.com/api/photos', {
    method: 'POST',
    headers: {
      origin: 'https://photo.example.com', 'Content-Type': 'image/png',
      cookie: `${COOKIE_NAME}=${cookie}`, 'x-idempotency-key': KEY,
    },
    body,
  }))
}

describe('authenticated final composite upload', () => {
  beforeEach(() => {
    vi.stubEnv('SESSION_SECRET', 'test-secret-with-at-least-thirty-two-characters')
    vi.stubEnv('PUBLIC_SITE_URL', 'https://photo.example.com')
    vi.stubEnv('PHOTO_RETENTION_SECONDS', '86400')
    cookie = createSession()
    state.rows.clear()
    state.objects.clear()
    state.rate.mockReset()
    state.upload.mockReset()
    state.failNextFinalize = false
    state.finalizations = 0
    state.upload.mockImplementation(async (path: string) => {
      if (state.objects.has(path)) return { error: { statusCode: '409', message: 'The resource already exists' } }
      state.objects.add(path)
      await Promise.resolve()
      return { error: null }
    })
  })
  afterEach(() => vi.unstubAllEnvs())

  it('stores one final PNG with a UUID path and hash-only download capability', async () => {
    const response = await upload()
    expect(response.status).toBe(201)
    const result = await response.json()
    expect(result.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    const row = [...state.rows.values()][0]!
    expect(row.storage_path).toMatch(/^[0-9a-f-]{36}\.png$/)
    expect(row.token_hash).not.toEqual(result.token)
    expect(row.token_hash).toMatch(/^[a-f0-9]{64}$/)
    expect(new Date(row.expires_at!).getTime() - new Date(row.uploaded_at!).getTime()).toBe(86400000)
    expect(state.upload).toHaveBeenCalledWith(row.storage_path, expect.any(Buffer), { contentType: 'image/png', cacheControl: '0', upsert: false })
  })

  it('returns the same capability and expiration on a retry without a second storage upload', async () => {
    const first = await (await upload()).json()
    const retry = await upload()
    expect(retry.status).toBe(200)
    expect(await retry.json()).toEqual(first)
    expect(state.upload).toHaveBeenCalledTimes(1)
    expect(state.objects.size).toBe(1)
  })

  it('concurrent retries keep one object, one completion time and the same token', async () => {
    const responses = await Promise.all([upload(), upload()])
    expect(responses.map(response => response.status).sort()).toEqual([200, 201])
    const results = await Promise.all(responses.map(response => response.json()))
    expect(results[0]).toEqual(results[1])
    expect(state.rows.size).toBe(1)
    expect(state.objects.size).toBe(1)
    expect(state.finalizations).toBe(1)
  })

  it('recovers when storage succeeds but writing completion metadata is interrupted', async () => {
    state.failNextFinalize = true
    expect((await upload()).status).toBe(503)
    expect([...state.rows.values()][0]!.status).toBe('pending')
    expect((await upload()).status).toBe(200)
    expect([...state.rows.values()][0]!.status).toBe('ready')
    expect(state.objects.size).toBe(1)
  })

  it('refuses a reused idempotency key with different photo pixels', async () => {
    expect((await upload()).status).toBe(201)
    expect((await upload(composite(255))).status).toBe(409)
    expect(state.upload).toHaveBeenCalledTimes(1)
  })
})
