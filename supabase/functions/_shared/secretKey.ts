/** New Supabase API secret keys only. Never accept public keys or legacy JWT keys. */
export function isSupabaseSecretKey(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('sb_secret_') && value.length > 'sb_secret_'.length && !/\s/.test(value)
}

/** Supabase reserves SUPABASE_* for injected variables; custom overrides use YCC_*. */
export function edgeSecretKey(getEnv: (name: string) => string | undefined): string | null {
  const override = getEnv('YCC_SUPABASE_SECRET_KEY')
  if (override) return isSupabaseSecretKey(override) ? override : null

  try {
    const keys: unknown = JSON.parse(getEnv('SUPABASE_SECRET_KEYS') || '{}')
    if (!keys || typeof keys !== 'object' || Array.isArray(keys)) return null
    const key = (keys as Record<string, unknown>).default
    return isSupabaseSecretKey(key) ? key : null
  } catch {
    return null
  }
}
