import { getAttachmentBucket, getSupabaseStorageClient } from "../config/supabaseStorage.js";
import {
  claimStorageCleanupJobs,
  markStorageCleanupDone,
  markStorageCleanupFailed,
} from "../repositories/storageCleanupRepository.js";
import { validateAttachmentStorageKey } from "./fileService.js";

function isConfirmedObjectMissing(error) {
  const code = String(error?.code || error?.error || "").toLowerCase();
  const message = String(error?.message || "").toLowerCase();
  return ["objectnotfound", "nosuchkey", "object_not_found"].includes(code) ||
    /object (was )?not found|no such key/.test(message);
}

async function deleteStorageObject(job, storageClient) {
  validateAttachmentStorageKey(job.storage_key);
  if (job.bucket !== getAttachmentBucket()) throw new Error("Unexpected Storage bucket in cleanup job.");
  const { error } = await storageClient.storage.from(job.bucket).remove([job.storage_key]);
  if (!error) return "deleted";
  if (isConfirmedObjectMissing(error)) return "already_missing";
  throw error;
}

export async function processStorageCleanupBatch({
  limit = 20,
  timeBudgetMs = 20_000,
  now = () => Date.now(),
  repository = {},
  storageClient = getSupabaseStorageClient(),
  logger = console,
} = {}) {
  const claim = repository.claim || claimStorageCleanupJobs;
  const markDone = repository.markDone || markStorageCleanupDone;
  const markFailed = repository.markFailed || markStorageCleanupFailed;
  const startedAt = now();
  const jobs = await claim({ limit: Math.min(limit, 20) });
  const summary = { claimed: jobs.length, deleted: 0, alreadyMissing: 0, retried: 0, failed: 0, skipped: 0 };

  for (const job of jobs) {
    if (now() - startedAt >= timeBudgetMs) {
      summary.skipped += 1;
      continue;
    }
    // Orphan reconciliation is report-only until uploads and cleanup have a
    // shared coordination mechanism. Never let such a job reach Storage.
    if (job.source === "ORPHAN_RECONCILIATION") {
      logger.warn?.("Ignoring report-only orphan cleanup job:", {
        bucket: job.bucket, storageKey: job.storage_key, jobId: job.job_id,
      });
      summary.skipped += 1;
      continue;
    }
    try {
      const result = await deleteStorageObject(job, storageClient);
      const updated = await markDone(job);
      if (!updated) {
        logger.error("Storage cleanup completed but lease was no longer valid:", {
          bucket: job.bucket, storageKey: job.storage_key, jobId: job.job_id,
        });
        summary.skipped += 1;
      } else if (result === "already_missing") summary.alreadyMissing += 1;
      else summary.deleted += 1;
    } catch (error) {
      try {
        const outcome = await markFailed(job, error);
        if (outcome.updated && outcome.status === "FAILED") summary.failed += 1;
        else if (outcome.updated) summary.retried += 1;
        else summary.skipped += 1;
      } catch (recordError) {
        logger.error("Storage cleanup result could not be recorded:", {
          bucket: job.bucket, storageKey: job.storage_key, jobId: job.job_id,
          error: recordError.message, originalError: error.message,
        });
      }
    }
  }
  return summary;
}

export { isConfirmedObjectMissing };
