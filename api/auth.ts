import type { VercelRequest, VercelResponse } from '../server/http.js'
import { ApiError, assertSameOrigin, clientKey, constantEqual, cookieHeader, createSession, privateHeaders, requireMethod, respondError, sessionFromRequest } from '../server/security.js'
import { consumeRateLimit, isConfigured } from '../server/supabase.js'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  privateHeaders(res)
  try {
    requireMethod(req, res, ['GET', 'POST', 'DELETE'])
    if (req.method === 'GET') return res.status(200).json({ authenticated: Boolean(isConfigured() && sessionFromRequest(req)) })
    assertSameOrigin(req)
    if (req.method === 'DELETE') {
      res.setHeader('Set-Cookie', cookieHeader('', 0))
      return res.status(200).json({ authenticated: false })
    }
    if (!isConfigured()) throw new ApiError(503, 'NOT_CONFIGURED', '행사 서버 환경변수를 설정해 주세요.')
    if (!req.headers['content-type']?.startsWith('application/json')) throw new ApiError(415, 'INVALID_BODY', 'JSON 요청이 필요합니다.')
    const contentLength = Number(req.headers['content-length'] || '0')
    if (contentLength > 2048) throw new ApiError(413, 'INVALID_BODY', '요청이 너무 큽니다.')
    await consumeRateLimit('login', clientKey(req), 900, 8)
    const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) as { password?: unknown } | undefined
    if (typeof body?.password !== 'string' || body.password.length > 512 || !constantEqual(body.password, process.env.EVENT_PASSWORD!)) throw new ApiError(401, 'INVALID_PASSWORD', '행사 비밀번호를 확인해 주세요.')
    res.setHeader('Set-Cookie', cookieHeader(createSession()))
    return res.status(200).json({ authenticated: true })
  } catch (error) { return respondError(res, error) }
}
