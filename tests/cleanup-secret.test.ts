import { describe, expect, it, vi } from 'vitest'
import { edgeSecretKey } from '../supabase/functions/_shared/secretKey'

const DEFAULT_KEY = 'sb_secret_injected_default_test_only'
const OVERRIDE_KEY = 'sb_secret_explicit_override_test_only'
function environment(values: Record<string, string>) {
  return vi.fn((name: string) => values[name])
}

describe('cleanup Edge Function Secret Key resolution', () => {
  it('uses the injected default Secret Key without reading legacy credentials', () => {
    const getEnv = environment({
      SUPABASE_SECRET_KEYS: JSON.stringify({ default: DEFAULT_KEY, another: 'sb_secret_another_test_only' }),
      SUPABASE_SERVICE_ROLE_KEY: 'eyJ.legacy-service-role-key.signature',
    })
    expect(edgeSecretKey(getEnv)).toBe(DEFAULT_KEY)
    expect(getEnv).not.toHaveBeenCalledWith('SUPABASE_SERVICE_ROLE_KEY')
  })

  it('prefers an explicit non-reserved override for a custom or local key', () => {
    const getEnv = environment({ YCC_SUPABASE_SECRET_KEY: OVERRIDE_KEY, SUPABASE_SECRET_KEYS: JSON.stringify({ default: DEFAULT_KEY }) })
    expect(edgeSecretKey(getEnv)).toBe(OVERRIDE_KEY)
    expect(getEnv).not.toHaveBeenCalledWith('SUPABASE_SECRET_KEYS')
  })

  it.each(['sb_publishable_public_key', 'eyJ.legacy-service-role-key.signature', 'sb_secret_', 'sb_secret_invalid\nkey'])('fails closed on an invalid explicit key instead of using the injected key: %j', override => {
    const getEnv = environment({ YCC_SUPABASE_SECRET_KEY: override, SUPABASE_SECRET_KEYS: JSON.stringify({ default: DEFAULT_KEY }) })
    expect(edgeSecretKey(getEnv)).toBeNull()
    expect(getEnv).not.toHaveBeenCalledWith('SUPABASE_SECRET_KEYS')
  })

  it.each(['', '{broken-json', 'null', '[]', '"sb_secret_string_is_not_a_map"', '{}', '{"another":"sb_secret_not_default"}', '{"default":123}', '{"default":"sb_publishable_public_key"}', '{"default":"eyJ.legacy.signature"}'])('returns a safe configuration failure for invalid injected credentials: %j', injected => {
    expect(edgeSecretKey(environment({ SUPABASE_SECRET_KEYS: injected }))).toBeNull()
  })

  it('never substitutes the legacy key when injected Secret Keys are missing', () => {
    expect(edgeSecretKey(environment({ SUPABASE_SERVICE_ROLE_KEY: 'eyJ.legacy.signature' }))).toBeNull()
  })

  it('allows an unset override to use the default injected Secret Key', () => {
    expect(edgeSecretKey(environment({ YCC_SUPABASE_SECRET_KEY: '', SUPABASE_SECRET_KEYS: JSON.stringify({ default: DEFAULT_KEY }) }))).toBe(DEFAULT_KEY)
  })
})
