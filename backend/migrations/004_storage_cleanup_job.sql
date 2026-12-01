BEGIN;

CREATE TABLE storage_cleanup_job (
    job_id BIGSERIAL PRIMARY KEY,
    bucket TEXT NOT NULL DEFAULT 'wctr-attachments'
        CHECK (bucket = 'wctr-attachments'),
    storage_key TEXT NOT NULL CHECK (BTRIM(storage_key) <> ''),
    source TEXT NOT NULL CHECK (source IN (
        'DOCUMENT_DELETE', 'ATTACHMENT_DELETE',
        'UPLOAD_COMPENSATION', 'ORPHAN_RECONCILIATION'
    )),
    document_id BIGINT,
    file_attachment_id BIGINT,
    status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'PROCESSING', 'RETRY', 'DONE', 'FAILED')),
    attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    max_attempts INTEGER NOT NULL DEFAULT 10 CHECK (max_attempts = 10),
    available_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    lease_token UUID,
    lease_until TIMESTAMPTZ,
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMPTZ,
    CONSTRAINT storage_cleanup_job_bucket_key_unique UNIQUE (bucket, storage_key),
    CONSTRAINT storage_cleanup_job_lease_state_check CHECK (
        (status = 'PROCESSING' AND lease_token IS NOT NULL AND lease_until IS NOT NULL)
        OR (status <> 'PROCESSING' AND lease_token IS NULL AND lease_until IS NULL)
    ),
    CONSTRAINT storage_cleanup_job_completion_check CHECK (
        (status = 'DONE' AND completed_at IS NOT NULL)
        OR (status <> 'DONE' AND completed_at IS NULL)
    )
);

CREATE INDEX storage_cleanup_job_ready_idx
    ON storage_cleanup_job (available_at, created_at, job_id)
    WHERE status IN ('PENDING', 'RETRY');

CREATE INDEX storage_cleanup_job_expired_lease_idx
    ON storage_cleanup_job (lease_until, job_id)
    WHERE status = 'PROCESSING';

CREATE INDEX storage_cleanup_job_failed_idx
    ON storage_cleanup_job (updated_at DESC)
    WHERE status = 'FAILED';

COMMIT;
