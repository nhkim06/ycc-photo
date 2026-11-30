-- Run once in the Supabase SQL editor before deploying the website.
-- Only the service-role server and the authenticated cleanup function use these tables.
create table if not exists public.photo_sessions (
  id uuid primary key,
  idempotency_key uuid not null unique,
  content_sha256 text not null check (content_sha256 ~ '^[0-9a-f]{64}$'),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  storage_path text not null unique,
  status text not null default 'pending' check (status in ('pending', 'ready')),
  created_at timestamptz not null default now(),
  uploaded_at timestamptz,
  expires_at timestamptz,
  constraint ready_has_expiry check (
    (status = 'pending' and uploaded_at is null and expires_at is null)
    or (status = 'ready' and uploaded_at is not null and expires_at > uploaded_at and expires_at <= uploaded_at + interval '24 hours')
  ),
  constraint uuid_png_path check (storage_path = id::text || '.png')
);
create index if not exists photo_sessions_expiration on public.photo_sessions (expires_at) where status = 'ready';
create index if not exists photo_sessions_pending on public.photo_sessions (created_at) where status = 'pending';

alter table public.photo_sessions enable row level security;
revoke all on public.photo_sessions from anon, authenticated;
grant all on public.photo_sessions to service_role;
-- Deliberately create no client RLS policies: clients cannot enumerate photos.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ycc-photos', 'ycc-photos', false, 4194304, array['image/png'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
-- Do not create SELECT/INSERT policies on storage.objects for this bucket.

create table if not exists public.ycc_rate_limits (
  scope text not null,
  key_hash text not null,
  window_start bigint not null,
  request_count integer not null default 1,
  expires_at timestamptz not null,
  primary key (scope, key_hash, window_start)
);
create index if not exists ycc_rate_limits_expiration on public.ycc_rate_limits (expires_at);
alter table public.ycc_rate_limits enable row level security;
revoke all on public.ycc_rate_limits from anon, authenticated;
grant all on public.ycc_rate_limits to service_role;

-- Atomic, persistent limits work across cold starts and concurrent Vercel instances.
create or replace function public.ycc_consume_rate_limit(
  p_scope text,
  p_key text,
  p_window_seconds integer,
  p_max_requests integer
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window bigint;
  v_count integer;
begin
  if p_window_seconds < 1 or p_window_seconds > 86400 or p_max_requests < 1 or p_max_requests > 10000
     or length(p_scope) > 100 or p_key !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid rate limit parameters';
  end if;
  v_window := floor(extract(epoch from clock_timestamp()) / p_window_seconds)::bigint;
  insert into public.ycc_rate_limits(scope, key_hash, window_start, request_count, expires_at)
  values(p_scope, p_key, v_window, 1, to_timestamp((v_window + 1) * p_window_seconds))
  on conflict(scope, key_hash, window_start)
  do update set request_count = public.ycc_rate_limits.request_count + 1
  returning request_count into v_count;
  return v_count <= p_max_requests;
end;
$$;
revoke all on function public.ycc_consume_rate_limit(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.ycc_consume_rate_limit(text, text, integer, integer) to service_role;
