import { createClient } from 'npm:@supabase/supabase-js@2'
import { edgeSecretKey } from '../_shared/secretKey.ts'

/** Called by pg_cron every five minutes. No photo bodies or capabilities are logged. */
Deno.serve(async (request: Request) => {
  const responseHeaders = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: responseHeaders })
  if (request.method !== 'POST') return respond({ error: 'Method not allowed' }, 405)
  const expected = Deno.env.get('CLEANUP_SECRET')
  const actual = request.headers.get('x-cleanup-secret') || ''
  if (!expected || expected.length < 32 || actual.length > 512) return respond({ error: 'Unauthorized' }, 401)
  const encoder = new TextEncoder()
  const [first, second] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(expected)),
    crypto.subtle.digest('SHA-256', encoder.encode(actual)),
  ])
  const a = new Uint8Array(first)
  const b = new Uint8Array(second)
  let difference = 0
  for (let i = 0; i < a.length; i++) difference |= a[i]! ^ b[i]!
  if (difference !== 0) return respond({ error: 'Unauthorized' }, 401)

  const url = Deno.env.get('SUPABASE_URL')
  const key = edgeSecretKey(name => Deno.env.get(name))
  if (!url || !key) return respond({ error: 'Cleanup not configured' }, 503)
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const bucket = Deno.env.get('YCC_PHOTO_BUCKET') || 'ycc-photos'
  const now = new Date().toISOString()
  const stale = new Date(Date.now() - 30 * 60 * 1000).toISOString()
  let deleted = 0
  // Bound runtime, but clear up to 2,000 files per call. Any remaining files retry next run.
  for (let iteration = 0; iteration < 20; iteration++) {
    const { data: rows, error: queryError } = await supabase.from('photo_sessions')
      .select('id, storage_path')
      .or(`and(status.eq.ready,expires_at.lte.${now}),and(status.eq.pending,created_at.lte.${stale})`)
      .order('created_at', { ascending: true }).limit(100)
    if (queryError) return respond({ error: 'Metadata query failed', deleted }, 503)
    if (!rows?.length) break
    // The Storage API performs real object deletion. Never delete storage.objects via SQL.
    const { error: storageError } = await supabase.storage.from(bucket).remove(rows.map(row => row.storage_path))
    if (storageError) return respond({ error: 'Object deletion failed; will retry', deleted }, 503)
    // Metadata is removed ONLY after the Storage API succeeds. A retry is safe if the
    // next database deletion fails: removal of an already-absent object is idempotent.
    const { error: deleteError } = await supabase.from('photo_sessions').delete().in('id', rows.map(row => row.id))
    if (deleteError) return respond({ error: 'Metadata deletion failed; will retry', deleted }, 503)
    deleted += rows.length
    if (rows.length < 100) break
  }
  const { error: rateError } = await supabase.from('ycc_rate_limits').delete().lt('expires_at', now)
  if (rateError) return respond({ error: 'Rate-limit cleanup failed; will retry', deleted }, 503)
  return respond({ deleted })
})
