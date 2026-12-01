-- Test-only setup for the PostgreSQL concurrency integration test.
-- This script refuses to run against anything except the local test database.
BEGIN;

DO $$
BEGIN
    IF current_database() <> 'wctr_archive_test' THEN
        RAISE EXCEPTION 'Refusing test setup on database %; expected wctr_archive_test.', current_database();
    END IF;
END
$$;

ALTER TABLE storage_cleanup_job
    DROP CONSTRAINT IF EXISTS storage_cleanup_job_bucket_check;

ALTER TABLE storage_cleanup_job
    ADD CONSTRAINT storage_cleanup_job_bucket_check
    CHECK (bucket IN ('wctr-attachments', 'wctr-attachments-test'));

COMMIT;
