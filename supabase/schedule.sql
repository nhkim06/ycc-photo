-- 1. Deploy cleanup-photos and set its CLEANUP_SECRET first.
-- 2. Replace BOTH placeholder values below in the SQL editor (never in source control).
--    Use a random 32+ character secret, matching the Edge Function's CLEANUP_SECRET.
-- 3. Execute this file. Schedule runs in UTC and is independent of kiosk time zones.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
create extension if not exists supabase_vault with schema vault;

-- Run these two statements once; for rotation use vault.update_secret(id, new_value).
select vault.create_secret('https://dfyndksihiovzkvmxqge.supabase.co', 'ycc_project_url', 'YCC cleanup project URL');
select vault.create_secret('J_nH1_Bf7RqTZ70pnKSblc-ysiwgDFkBkwh6c9PCp3PXDHOpdxTU20FclspemKQw', 'ycc_cleanup_secret', 'YCC cleanup request secret');

-- Re-running schedule creation does not duplicate the job.
select cron.unschedule(jobid) from cron.job where jobname = 'ycc-delete-expired-photos';

select cron.schedule(
  'ycc-delete-expired-photos',
  '*/5 * * * *',
  $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'ycc_project_url' limit 1) || '/functions/v1/cleanup-photos',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cleanup-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'ycc_cleanup_secret' limit 1)
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 120000
    );
  $job$
);

-- Operational checks (run manually after scheduling):
-- select jobid, schedule, active from cron.job where jobname = 'ycc-delete-expired-photos';
-- select status, return_message, start_time from cron.job_run_details order by start_time desc limit 10;
-- select status_code, error_msg, created from net._http_response order by created desc limit 10;
-- Cron success means the HTTP call was enqueued; inspect HTTP status and the actual bucket
-- to verify object deletion. Enable alerts if cleanup fails or expired records accumulate.
