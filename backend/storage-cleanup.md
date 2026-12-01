# Storage cleanup worker

## Local setup

1. Apply `migrations/004_storage_cleanup_job.sql` manually to a **non-production** PostgreSQL database after migrations 001–003. The application does not run migrations automatically.
2. Configure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and a random `CRON_SECRET` in `backend/.env`. Keep the service role key and cron secret server-side only.
3. Start the backend with `npm run dev`.
4. Trigger one bounded invocation from PowerShell:

   ```powershell
   $env:CRON_SECRET = "the-same-local-secret-configured-in-backend-env"
   Invoke-RestMethod -Method Get `
     -Uri http://localhost:3000/api/internal/storage-cleanup `
     -Headers @{ Authorization = "Bearer $env:CRON_SECRET" }
   ```

   The worker can delete objects represented by durable outbox jobs. Orphan reconciliation is report-only and does not enqueue or delete candidates.

## Vercel

The backend Vercel project must use `backend` as its project root and deploy the Express app exported from `src/app.js`. Configure `CRON_SECRET`, database variables, and Supabase server credentials in the Vercel project settings. `vercel.json` uses one daily invocation at 03:00 UTC so its default schedule is compatible with Hobby's once-per-day cadence. On a plan that supports hourly cron, change the schedule to `0 * * * *`; do not assume hourly execution on Hobby. Cron routes run against production deployments and must remain protected by the Bearer secret.

The Function max duration is set to 30 seconds. The worker claims at most 20 jobs, uses a 120-second lease, processes a bounded time budget, and leaves unfinished jobs to lease recovery. Observe actual Supabase latency before raising batch size, concurrency, or runtime.

## Orphan reconciliation safety

The scanner lists at most 100 root objects per invocation, filters for UUID attachment keys older than 24 hours, and checks PostgreSQL metadata. If PostgreSQL lookup fails, that scan aborts. It reports candidate keys to server logs and never automatically enqueues or removes them.

Automatic deletion of listing-derived orphans remains disabled because the current upload flow does not coordinate its Storage upload/metadata insert with a concurrent orphan scan. To enable it safely, add a durable per-key coordination protocol shared by metadata insertion and deletion (for example, a storage-key lifecycle/claim record with atomic state transitions), then test the race against real PostgreSQL and Storage. Until then, review candidates and resolve them manually.

## Integration tests

Set `STORAGE_CLEANUP_TEST_DATABASE_URL` only to a dedicated non-production database with migration 004 already applied, then run `npm run test:storage:integration`. The integration suite asserts the database name contains `test` and removes only its own generated job rows. Supabase Storage integration should use a separate test project/bucket and explicit test credentials; no Storage integration is run by default.

For the Supabase Storage integration case, set `STORAGE_CLEANUP_TEST_SUPABASE=true` and `SUPABASE_STORAGE_TEST_NONPRODUCTION=true` only when `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` belong to an isolated test project. It uploads one generated test object and deletes it in a `finally` block. It is skipped by default.
