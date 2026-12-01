import pool from "../config/database.js";

export const MAX_STORAGE_CLEANUP_ATTEMPTS = 10;
export const STORAGE_CLEANUP_LEASE_SECONDS = 120;

export async function enqueueStorageCleanupJobs(jobs, databaseClient = pool) {
  if (!jobs.length) return { created: [], reactivated: [], alreadyAvailable: [] };
  const values = [];
  const tuples = jobs.map((job) => {
    const offset = values.length;
    values.push(job.bucket, job.storageKey, job.source, job.documentId ?? null, job.fileAttachmentId ?? null, job.availableAt ?? null);
    return `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5}, COALESCE($${offset + 6}::timestamptz, CURRENT_TIMESTAMP))`;
  });
  const result = await databaseClient.query(
    `INSERT INTO storage_cleanup_job (
       bucket, storage_key, source, document_id, file_attachment_id, available_at
     ) VALUES ${tuples.join(", ")}
     ON CONFLICT (bucket, storage_key) DO UPDATE
       SET source = EXCLUDED.source,
           document_id = EXCLUDED.document_id,
           file_attachment_id = EXCLUDED.file_attachment_id,
           status = 'PENDING',
           attempt_count = 0,
           available_at = EXCLUDED.available_at,
           lease_token = NULL,
           lease_until = NULL,
           last_error = NULL,
           updated_at = CURRENT_TIMESTAMP,
           completed_at = NULL
     WHERE storage_cleanup_job.status IN ('DONE', 'FAILED')
     RETURNING job_id, bucket, storage_key, status, (xmax = 0) AS inserted`,
    values
  );
  const created = result.rows.filter((row) => row.inserted);
  const reactivated = result.rows.filter((row) => !row.inserted);
  const mutatedKeys = new Set(result.rows.map((row) => `${row.bucket}\u0000${row.storage_key}`));
  const unchangedKeys = jobs.filter((job) => !mutatedKeys.has(`${job.bucket}\u0000${job.storageKey}`));

  // Rows omitted by the conflict WHERE were active when PostgreSQL resolved
  // the conflict; the statement changes neither their state nor their lease.
  const alreadyAvailable = unchangedKeys.map((job) => ({
    bucket: job.bucket,
    storage_key: job.storageKey,
    status: "ACTIVE",
  }));

  return { created, reactivated, alreadyAvailable };
}

export async function claimStorageCleanupJobs({ limit = 20, now = new Date(), jobIds = null } = {}, databasePool = pool) {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `UPDATE storage_cleanup_job
          SET status = 'FAILED', lease_token = NULL, lease_until = NULL,
              last_error = COALESCE(last_error, 'Lease expired after maximum attempts.'),
              updated_at = CURRENT_TIMESTAMP
        WHERE status = 'PROCESSING' AND lease_until <= $1 AND attempt_count >= max_attempts
          AND ($2::bigint[] IS NULL OR job_id = ANY($2::bigint[]))`,
      [now, jobIds]
    );
    const result = await client.query(
      `WITH candidates AS (
         SELECT job_id
           FROM storage_cleanup_job
          WHERE attempt_count < max_attempts
            AND source <> 'ORPHAN_RECONCILIATION'
            AND ($4::bigint[] IS NULL OR job_id = ANY($4::bigint[]))
            AND ((status IN ('PENDING', 'RETRY') AND available_at <= $1)
              OR (status = 'PROCESSING' AND lease_until <= $1))
          ORDER BY available_at, created_at, job_id
          FOR UPDATE SKIP LOCKED
          LIMIT $2
       )
       UPDATE storage_cleanup_job AS job
          SET status = 'PROCESSING',
              attempt_count = job.attempt_count + 1,
              lease_token = gen_random_uuid(),
              lease_until = $1 + ($3 * INTERVAL '1 second'),
              updated_at = $1
         FROM candidates
        WHERE job.job_id = candidates.job_id
       RETURNING job.job_id, job.bucket, job.storage_key, job.source,
                 job.document_id, job.file_attachment_id, job.attempt_count,
                 job.max_attempts, job.lease_token, job.lease_until`,
      [now, Math.min(Math.max(Number(limit) || 1, 1), 20), STORAGE_CLEANUP_LEASE_SECONDS, jobIds]
    );
    await client.query("COMMIT");
    return result.rows;
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch { /* preserve original error */ }
    throw error;
  } finally {
    client.release();
  }
}

export async function markStorageCleanupDone(job, databasePool = pool) {
  const result = await databasePool.query(
    `UPDATE storage_cleanup_job
        SET status = 'DONE', completed_at = CURRENT_TIMESTAMP,
            lease_token = NULL, lease_until = NULL, last_error = NULL,
            updated_at = CURRENT_TIMESTAMP
      WHERE job_id = $1 AND status = 'PROCESSING' AND lease_token = $2
        AND lease_until > CURRENT_TIMESTAMP`,
    [job.job_id, job.lease_token]
  );
  return result.rowCount === 1;
}

export async function markStorageCleanupFailed(job, error, databasePool = pool, random = Math.random) {
  const terminal = job.attempt_count >= job.max_attempts;
  const exponentialMs = Math.min(30_000 * (2 ** Math.max(job.attempt_count - 1, 0)), 6 * 60 * 60 * 1000);
  const jitteredMs = Math.floor(exponentialMs * (0.5 + random() * 0.5));
  const retryAt = new Date(Date.now() + jitteredMs);
  const safeMessage = String(error?.message || error || "Unknown Storage cleanup error").slice(0, 2000);
  const result = await databasePool.query(
    `UPDATE storage_cleanup_job
        SET status = $3,
            available_at = CASE WHEN $3 = 'RETRY' THEN $4 ELSE available_at END,
            lease_token = NULL, lease_until = NULL,
            last_error = $5, updated_at = CURRENT_TIMESTAMP
      WHERE job_id = $1 AND status = 'PROCESSING' AND lease_token = $2
        AND lease_until > CURRENT_TIMESTAMP`,
    [job.job_id, job.lease_token, terminal ? "FAILED" : "RETRY", retryAt, safeMessage]
  );
  return { updated: result.rowCount === 1, status: terminal ? "FAILED" : "RETRY", retryAt };
}

export async function findAttachmentStorageKeys(keys, databasePool = pool) {
  if (!keys.length) return [];
  const result = await databasePool.query(
    "SELECT storage_key FROM file_attachment WHERE storage_key = ANY($1::text[])",
    [keys]
  );
  return result.rows.map((row) => row.storage_key);
}
