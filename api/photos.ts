import { randomUUID } from 'node:crypto'
import type { VercelRequest, VercelResponse } from '../server/http.js'
import { ApiError, assertSameOrigin, clientKey, downloadToken, privateHeaders, remainingSignedSeconds, requireMethod, requireSession, respondError, retentionSeconds, sha256, signedUrlExpiry } from '../server/security.js'
import { readImageBody, validatePrintPng } from '../server/png.js'
import { adminClient, consumeRateLimit, photoBucket } from '../server/supabase.js'

type PhotoRow = {
  id: string
  idempotency_key: string
  content_sha256: string
  token_hash: string
  storage_path: string
  status: 'pending' | 'ready'
  created_at: string
  expires_at: string | null
}

async function upload(req: VercelRequest, res: VercelResponse, rawRequest: Request) {
  assertSameOrigin(req)
  const session = requireSession(req)
  const client = adminClient()
  const idempotencyKey = req.headers['x-idempotency-key']
  if (typeof idempotencyKey !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)) throw new ApiError(400, 'INVALID_IDEMPOTENCY_KEY', '업로드 식별자가 올바르지 않습니다.')
  await consumeRateLimit('upload-session', sha256(session.sid), 3600, 60)
  await consumeRateLimit('upload-ip', clientKey(req), 3600, 120)
  const image = await readImageBody(req, rawRequest)
  validatePrintPng(image)
  const contentHash = sha256(image)
  const token = downloadToken(idempotencyKey, contentHash)
  const proposedId = randomUUID()
  const proposed = { id: proposedId, idempotency_key: idempotencyKey, content_sha256: contentHash, token_hash: sha256(token), storage_path: `${proposedId}.png`, status: 'pending' }
  const { error: insertError } = await client.from('photo_sessions').insert(proposed)
  if (insertError && insertError.code !== '23505') throw new ApiError(503, 'UPLOAD_FAILED', '사진 저장을 준비하지 못했습니다. 다시 시도해 주세요.')
  const { data, error: findError } = await client.from('photo_sessions').select('*').eq('idempotency_key', idempotencyKey).single()
  if (findError || !data) throw new ApiError(503, 'UPLOAD_FAILED', '사진 저장을 준비하지 못했습니다. 다시 시도해 주세요.')
  const row = data as PhotoRow
  if (row.content_sha256 !== contentHash || row.token_hash !== sha256(token)) throw new ApiError(409, 'IDEMPOTENCY_CONFLICT', '다른 사진에 사용한 업로드 식별자입니다. 다시 합성해 주세요.')
  if (row.status === 'ready') {
    if (!row.expires_at || new Date(row.expires_at).getTime() <= Date.now()) throw new ApiError(410, 'PHOTO_EXPIRED', '사진 보관 기간이 만료되었습니다.')
    return res.status(200).json({ token, expiresAt: row.expires_at })
  }
  // An interrupted pending upload may only be resumed during its first ten minutes.
  if (new Date(row.created_at).getTime() < Date.now() - 10 * 60 * 1000) throw new ApiError(409, 'UPLOAD_EXPIRED', '이전 업로드가 만료되었습니다. 새 촬영을 시작해 주세요.')
  const { error: uploadError } = await client.storage.from(photoBucket()).upload(row.storage_path, image, { contentType: 'image/png', cacheControl: '0', upsert: false })
  // A successful object upload followed by an interrupted metadata write is safe to resume.
  const uploadStatus = uploadError && 'statusCode' in uploadError ? String(uploadError.statusCode) : ''
  if (uploadError && uploadStatus !== '409' && !/already exists|duplicate/i.test(uploadError.message)) throw new ApiError(503, 'UPLOAD_FAILED', '사진 업로드에 실패했습니다. 다시 시도해 주세요.')
  const uploadedAt = new Date()
  const expiresAt = new Date(uploadedAt.getTime() + retentionSeconds() * 1000).toISOString()
  // This conditional update preserves the FIRST completion time under concurrent retries.
  const { error: updateError } = await client.from('photo_sessions').update({ status: 'ready', uploaded_at: uploadedAt.toISOString(), expires_at: expiresAt }).eq('id', row.id).eq('status', 'pending')
  if (updateError) throw new ApiError(503, 'UPLOAD_FAILED', '사진 업로드를 마무리하지 못했습니다. 다시 시도해 주세요.')
  const { data: complete, error: completeError } = await client.from('photo_sessions').select('expires_at').eq('id', row.id).eq('status', 'ready').single()
  if (completeError || !complete?.expires_at) throw new ApiError(503, 'UPLOAD_FAILED', '사진 업로드를 마무리하지 못했습니다. 다시 시도해 주세요.')
  return res.status(insertError ? 200 : 201).json({ token, expiresAt: complete.expires_at })
}

async function download(req: VercelRequest, res: VercelResponse) {
  const token = req.query.token
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw new ApiError(404, 'PHOTO_NOT_FOUND', '사진을 찾을 수 없습니다.')
  const client = adminClient()
  await consumeRateLimit('download', clientKey(req), 60, 120)
  const { data, error } = await client.from('photo_sessions').select('storage_path, expires_at').eq('token_hash', sha256(token)).eq('status', 'ready').maybeSingle()
  if (error) throw new ApiError(503, 'DOWNLOAD_FAILED', '사진을 불러오지 못했습니다. 다시 시도해 주세요.')
  // A removed record is indistinguishable from an expired link; do not expose existence.
  if (!data?.expires_at) throw new ApiError(410, 'PHOTO_EXPIRED', '사진 보관 기간이 만료되었습니다. 사진은 개인정보 보호를 위해 24시간 후 자동 삭제됩니다.')
  let seconds = remainingSignedSeconds(data.expires_at)
  if (seconds < 1) throw new ApiError(410, 'PHOTO_EXPIRED', '사진 보관 기간이 만료되었습니다. 사진은 개인정보 보호를 위해 24시간 후 자동 삭제됩니다.')
  // Short signed URLs keep object capabilities short-lived, and never exceed retention.
  const originalExpiry = new Date(data.expires_at).getTime()
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data: signed, error: signedError } = await client.storage.from(photoBucket()).createSignedUrl(data.storage_path, seconds, { download: 'YCC-PHOTO-4x6.png' })
    if (signedError || !signed?.signedUrl) throw new ApiError(503, 'DOWNLOAD_FAILED', '사진 다운로드 주소를 만들지 못했습니다. 다시 시도해 주세요.')
    const signedExpiry = signedUrlExpiry(signed.signedUrl)
    if (signedExpiry === null) throw new ApiError(503, 'DOWNLOAD_FAILED', '사진 다운로드 주소를 확인하지 못했습니다. 다시 시도해 주세요.')
    if (Date.now() >= originalExpiry) break
    if (signedExpiry <= originalExpiry) return res.status(200).json({ imageUrl: signed.signedUrl, expiresAt: data.expires_at })
    // Account for signing-server clock skew and network latency close to expiry.
    seconds = Math.min(remainingSignedSeconds(data.expires_at), seconds - Math.ceil((signedExpiry - originalExpiry) / 1000) - 1)
    if (seconds < 1) break
  }
  throw new ApiError(410, 'PHOTO_EXPIRED', '사진 보관 기간이 만료되었습니다. 사진은 개인정보 보호를 위해 24시간 후 자동 삭제됩니다.')
}

// A Web Request handler keeps the PNG stream intact. Vercel's Node body helper only
// parses JSON, text, form and octet-stream; image/png must be read as a raw stream.
export default {
  async fetch(request: Request): Promise<Response> {
    const requestHeaders: Record<string, string> = {}
    const query: Record<string, string> = {}
    request.headers.forEach((value, name) => { requestHeaders[name] = value })
    new URL(request.url).searchParams.forEach((value, name) => { query[name] = value })
    const req = {
      method: request.method,
      headers: requestHeaders,
      query,
    } as unknown as VercelRequest
    const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' })
    let status = 200
    let result: unknown
    const res = {
      setHeader(name: string, value: string | number | readonly string[]) { headers.set(name, String(value)); return this },
      status(code: number) { status = code; return this },
      json(body: unknown) { result = body; return this },
    } as unknown as VercelResponse
    privateHeaders(res)
    try {
      requireMethod(req, res, ['GET', 'POST'])
      if (req.method === 'POST') await upload(req, res, request)
      else await download(req, res)
    } catch (error) { respondError(res, error) }
    return new Response(JSON.stringify(result), { status, headers })
  },
}
