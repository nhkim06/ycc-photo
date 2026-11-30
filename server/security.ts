import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { VercelRequest, VercelResponse } from './http.js'

export const COOKIE_NAME = 'ycc_event'
export const SESSION_SECONDS = 12 * 60 * 60
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024
export const PRINT_WIDTH = 1200
export const PRINT_HEIGHT = 1800

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message) }
}

export function sha256(value: string | Buffer) {
  return createHash('sha256').update(value).digest('hex')
}

export function signingSecret() {
  const secret = process.env.SESSION_SECRET
  if (!secret || secret.length < 32) throw new ApiError(503, 'NOT_CONFIGURED', '행사 서버 설정이 필요합니다.')
  return secret
}

export function constantEqual(a: string, b: string) {
  const first = createHash('sha256').update(a).digest()
  const second = createHash('sha256').update(b).digest()
  return timingSafeEqual(first, second)
}

function sign(value: string) {
  return createHmac('sha256', signingSecret()).update(value).digest('base64url')
}

export function createSession(now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({ sid: randomBytes(24).toString('base64url'), exp: Math.floor(now / 1000) + SESSION_SECONDS })).toString('base64url')
  return `${payload}.${sign(payload)}`
}

export function verifySession(cookie: string | undefined, now = Date.now()): { sid: string; exp: number } | null {
  if (!cookie || !process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32 || cookie.length > 1024) return null
  const [payload, signature, extra] = cookie.split('.')
  if (!payload || !signature || extra || !constantEqual(sign(payload), signature)) return null
  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    if (typeof session.sid !== 'string' || !/^[A-Za-z0-9_-]{32}$/.test(session.sid) || !Number.isFinite(session.exp) || session.exp <= Math.floor(now / 1000)) return null
    return session
  } catch { return null }
}

export function sessionFromRequest(req: VercelRequest) {
  const raw = req.headers.cookie?.split(';').map(part => part.trim()).find(part => part.startsWith(`${COOKIE_NAME}=`))?.slice(COOKIE_NAME.length + 1)
  return verifySession(raw)
}

export function requireSession(req: VercelRequest) {
  const session = sessionFromRequest(req)
  if (!session) throw new ApiError(401, 'AUTH_REQUIRED', '행사 비밀번호로 촬영 기기를 연결해 주세요.')
  return session
}

export function cookieHeader(value: string, maxAge = SESSION_SECONDS) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  return `${COOKIE_NAME}=${value}; HttpOnly; SameSite=Strict; Path=/api; Max-Age=${maxAge}${secure}`
}

export function assertSameOrigin(req: VercelRequest) {
  const origin = req.headers.origin
  const site = process.env.PUBLIC_SITE_URL
  if (!origin || !site) throw new ApiError(403, 'ORIGIN_DENIED', '허용되지 않은 요청입니다.')
  try {
    if (new URL(origin).origin !== new URL(site).origin) throw new Error('origin')
  } catch { throw new ApiError(403, 'ORIGIN_DENIED', '허용되지 않은 요청입니다.') }
}

export function privateHeaders(res: VercelResponse) {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0')
  res.setHeader('CDN-Cache-Control', 'no-store')
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Vary', 'Cookie')
}

export function respondError(res: VercelResponse, error: unknown) {
  if (error instanceof ApiError) return res.status(error.status).json({ error: error.message, code: error.code })
  // Never log photos, capability tokens, signed URLs, request bodies, or cookies.
  return res.status(503).json({ error: '서버 연결에 실패했습니다. 잠시 후 다시 시도해 주세요.', code: 'SERVICE_UNAVAILABLE' })
}

export function requireMethod(req: VercelRequest, res: VercelResponse, allowed: string[]) {
  if (!allowed.includes(req.method || '')) {
    res.setHeader('Allow', allowed.join(', '))
    throw new ApiError(405, 'METHOD_NOT_ALLOWED', '지원하지 않는 요청입니다.')
  }
}

export function clientKey(req: VercelRequest) {
  const forwarded = req.headers['x-forwarded-for']
  const address = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim() || req.socket?.remoteAddress || 'unknown'
  return createHmac('sha256', signingSecret()).update(`ip:${address}`).digest('hex')
}

export function downloadToken(idempotencyKey: string, contentHash: string) {
  return createHmac('sha256', signingSecret()).update(`photo:${idempotencyKey}:${contentHash}`).digest('base64url')
}

export function remainingSignedSeconds(expiresAt: string, now = Date.now()) {
  // Floor guarantees the signed URL cannot outlive the original record.
  return Math.max(0, Math.min(60, Math.floor((new Date(expiresAt).getTime() - now) / 1000)))
}

export function signedUrlExpiry(url: string): number | null {
  try {
    const token = new URL(url).searchParams.get('token')
    const payload = token?.split('.')[1]
    if (!payload) return null
    const exp: unknown = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).exp
    return typeof exp === 'number' && Number.isFinite(exp) ? exp * 1000 : null
  } catch { return null }
}

export function retentionSeconds() {
  const seconds = Number(process.env.PHOTO_RETENTION_SECONDS || '86400')
  if (!Number.isInteger(seconds) || seconds < 60 || seconds > 86400) throw new ApiError(503, 'NOT_CONFIGURED', '사진 보관 기간 설정을 확인해 주세요.')
  return seconds
}
