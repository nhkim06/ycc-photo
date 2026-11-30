import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ createClient: vi.fn(() => ({ client: 'server-only' })) }))
vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.createClient }))

import { adminClient, isConfigured } from '../server/supabase'

describe('Supabase server Secret Key configuration', () => {
  beforeEach(() => {
    vi.stubEnv('SUPABASE_URL', 'https://project.example.com')
    vi.stubEnv('SUPABASE_SECRET_KEY', '')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'eyJ.legacy-service-role-key.signature')
    vi.stubEnv('EVENT_PASSWORD', 'test-event-password')
    vi.stubEnv('SESSION_SECRET', 'test-secret-with-at-least-thirty-two-characters')
    vi.stubEnv('PUBLIC_SITE_URL', 'https://photo.example.com')
    vi.stubEnv('PHOTO_RETENTION_SECONDS', '86400')
    mocks.createClient.mockClear()
  })
  afterEach(() => vi.unstubAllEnvs())

  it('passes the new Secret Key to a non-persistent server client', () => {
    vi.stubEnv('SUPABASE_SECRET_KEY', 'sb_secret_server_test_only')
    expect(isConfigured()).toBe(true)
    expect(adminClient()).toEqual({ client: 'server-only' })
    expect(mocks.createClient).toHaveBeenCalledExactlyOnceWith(
      'https://project.example.com',
      'sb_secret_server_test_only',
      { auth: { persistSession: false, autoRefreshToken: false } },
    )
  })

  it.each(['', 'sb_publishable_public_key', 'eyJ.legacy-service-role-key.signature', 'sb_secret_', ' sb_secret_copied_with_space'])('blocks incomplete or incorrect credentials without creating a client: %j', key => {
    vi.stubEnv('SUPABASE_SECRET_KEY', key)
    expect(isConfigured()).toBe(false)
    expect(() => adminClient()).toThrow('환경변수를 설정해 주세요.')
    expect(mocks.createClient).not.toHaveBeenCalled()
  })

  it('does not fall back to the legacy service-role variable', () => {
    expect(isConfigured()).toBe(false)
    expect(() => adminClient()).toThrow()
    expect(mocks.createClient).not.toHaveBeenCalled()
  })
})
