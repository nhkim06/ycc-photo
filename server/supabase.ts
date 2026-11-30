import { createClient } from '@supabase/supabase-js'
import { ApiError, retentionSeconds } from './security.js'
import { isSupabaseSecretKey } from '../supabase/functions/_shared/secretKey.js'

export function isConfigured() {
  return Boolean(process.env.SUPABASE_URL && isSupabaseSecretKey(process.env.SUPABASE_SECRET_KEY) && process.env.EVENT_PASSWORD && process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 32 && process.env.PUBLIC_SITE_URL)
}

export function adminClient() {
  if (!isConfigured()) throw new ApiError(503, 'NOT_CONFIGURED', 'QR 다운로드를 사용하려면 Supabase와 행사 서버 환경변수를 설정해 주세요.')
  retentionSeconds()
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false, autoRefreshToken: false } })
}

export function photoBucket() {
  return process.env.SUPABASE_PHOTO_BUCKET || 'ycc-photos'
}

export async function consumeRateLimit(scope: string, key: string, windowSeconds: number, maxRequests: number) {
  const { data, error } = await adminClient().rpc('ycc_consume_rate_limit', {
    p_scope: scope, p_key: key, p_window_seconds: windowSeconds, p_max_requests: maxRequests,
  })
  if (error) throw new ApiError(503, 'RATE_LIMIT_UNAVAILABLE', '행사 서버 설정을 확인해 주세요.')
  if (data !== true) throw new ApiError(429, 'RATE_LIMITED', '요청이 많습니다. 잠시 후 다시 시도해 주세요.')
}
