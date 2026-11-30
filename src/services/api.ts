export interface RuntimeConfig {
  storageReady: boolean
  authenticated: boolean
  requiresAuth: boolean
  localPreview?: boolean
}

export interface UploadedPhoto { token: string; expiresAt: string }
export class ApiError extends Error {
  constructor(message: string, public code = 'REQUEST_FAILED', public status = 0) { super(message) }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  let response: Response
  try {
    const timeout = AbortSignal.timeout(45000)
    response = await fetch(url, { ...options, credentials: 'same-origin', cache: 'no-store', signal: options?.signal ? AbortSignal.any([options.signal, timeout]) : timeout })
  } catch {
    throw new ApiError('네트워크 연결을 확인하고 다시 시도해 주세요.', 'NETWORK_ERROR')
  }
  if (!response.headers.get('content-type')?.includes('application/json')) throw new ApiError('서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.', 'SERVER_UNAVAILABLE', response.status)
  const data = await response.json()
  if (!response.ok) throw new ApiError(data.error || '요청을 처리하지 못했습니다.', data.code, response.status)
  return data as T
}

export async function getRuntimeConfig(): Promise<RuntimeConfig> {
  try { return await request<RuntimeConfig>('/api/config') }
  catch (error) {
    if (import.meta.env.MODE === 'development') return { storageReady: false, authenticated: false, requiresAuth: false, localPreview: true }
    throw error
  }
}
export const authenticate = (password: string) => request<{ authenticated: boolean }>('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) })
export const uploadPhoto = (blob: Blob, id: string, signal?: AbortSignal) => request<UploadedPhoto>('/api/photos', { method: 'POST', headers: { 'Content-Type': 'image/png', 'x-idempotency-key': id }, body: blob, signal })
export const getPhoto = (token: string) => request<{ imageUrl: string; expiresAt: string }>(`/api/photos?token=${encodeURIComponent(token)}`)

export function downloadBlob(blob: Blob, filename = 'YCC-photo-4x6.png') {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

export function formatExpiry(iso: string) {
  return new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' }).format(new Date(iso))
}
