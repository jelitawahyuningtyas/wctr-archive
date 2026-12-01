import assert from "node:assert/strict";
import test from "node:test";
import { processStorageCleanupBatch, isConfirmedObjectMissing } from "../src/services/storageCleanupWorker.js";
import { enqueueStorageCleanupJobs, claimStorageCleanupJobs, markStorageCleanupDone, markStorageCleanupFailed } from "../src/repositories/storageCleanupRepository.js";

const sampleJob = {
  job_id: 1,
  bucket: "wctr-attachments",
  storage_key: "9a128e01-c2b3-4ba3-9f06-3cf01b54e88d.pdf",
  source: "DOCUMENT_DELETE",
  attempt_count: 1,
  max_attempts: 10,
  lease_token: "lease-token",
};

test("enqueue uses one atomic upsert and reactivates only terminal rows", async () => {
  let call;
  const db = { async query(sql, values) {
    call = { sql, values };
    return { rows: [{ job_id: 1, bucket: "wctr-attachments", storage_key: sampleJob.storage_key, status: "PENDING", inserted: true }] };
  } };
  const result = await enqueueStorageCleanupJobs([
    { bucket: "wctr-attachments", storageKey: sampleJob.storage_key, source: "UPLOAD_COMPENSATION", documentId: 5 },
  ], db);
  assert.equal(result.created.length, 1);
  assert.equal(result.reactivated.length, 0);
  assert.equal(result.alreadyAvailable.length, 0);
  assert.match(call.sql, /ON CONFLICT \(bucket, storage_key\) DO UPDATE/);
  assert.match(call.sql, /status IN \('DONE', 'FAILED'\)/);
  assert.deepEqual(call.values, ["wctr-attachments", sampleJob.storage_key, "UPLOAD_COMPENSATION", 5, null, null]);
});

test("enqueue preserves a future available_at for signed-upload compensation", async () => {
  const availableAt = new Date(Date.now() + 26 * 60 * 60 * 1000);
  let call;
  const db = { async query(sql, values) {
    call = { sql, values };
    return { rows: [{ job_id: 8, bucket: "wctr-attachments", storage_key: sampleJob.storage_key, status: "PENDING", inserted: true }] };
  } };
  await enqueueStorageCleanupJobs([{
    bucket: "wctr-attachments",
    storageKey: sampleJob.storage_key,
    source: "UPLOAD_COMPENSATION",
    documentId: 5,
    availableAt,
  }], db);
  assert.equal(call.values[5], availableAt);
  assert.match(call.sql, /available_at = EXCLUDED\.available_at/);
});

test("enqueue reports created, reactivated, and already-available jobs accurately", async () => {
  const firstKey = sampleJob.storage_key;
  const secondKey = "0a128e01-c2b3-4ba3-9f06-3cf01b54e88d.pdf";
  const thirdKey = "1a128e01-c2b3-4ba3-9f06-3cf01b54e88d.pdf";
  const queries = [];
  const db = { async query(sql, values) {
    queries.push({ sql, values });
    if (queries.length === 1) return { rows: [
      { job_id: 1, bucket: "wctr-attachments", storage_key: firstKey, status: "PENDING", inserted: true },
      { job_id: 2, bucket: "wctr-attachments", storage_key: secondKey, status: "PENDING", inserted: false },
    ] };
    return { rows: [] };
  } };
  const result = await enqueueStorageCleanupJobs([
    { bucket: "wctr-attachments", storageKey: firstKey, source: "UPLOAD_COMPENSATION" },
    { bucket: "wctr-attachments", storageKey: secondKey, source: "DOCUMENT_DELETE" },
    { bucket: "wctr-attachments", storageKey: thirdKey, source: "UPLOAD_COMPENSATION" },
  ], db);
  assert.equal(result.created.length, 1);
  assert.equal(result.reactivated.length, 1);
  assert.equal(result.alreadyAvailable.length, 1);
  assert.match(queries[0].sql, /xmax = 0/);
  assert.equal(queries.length, 1);
  assert.equal(result.alreadyAvailable[0].status, "ACTIVE");
});

test("claim caps batch at twenty and uses SKIP LOCKED with expiring lease", async () => {
  const statements = [];
  const db = {
    async connect() {
      return {
        async query(sql, values) {
          statements.push({ sql, values });
          if (sql.includes("RETURNING job.job_id")) return { rows: [sampleJob] };
          return { rows: [], rowCount: 0 };
        },
        release() {},
      };
    },
  };
  const testJobIds = [41, 42];
  const jobs = await claimStorageCleanupJobs({ limit: 100, jobIds: testJobIds }, db);
  assert.equal(jobs.length, 1);
  const recoveryStatement = statements.find(({ sql }) => sql.includes("SET status = 'FAILED'"));
  assert.match(recoveryStatement.sql, /job_id = ANY\(\$2::bigint\[\]\)/);
  assert.deepEqual(recoveryStatement.values[1], testJobIds);
  const claimSql = statements.find(({ sql }) => sql.includes("RETURNING job.job_id")).sql;
  assert.match(claimSql, /FOR UPDATE SKIP LOCKED/);
  assert.match(claimSql, /source <> 'ORPHAN_RECONCILIATION'/);
  assert.equal(statements.find(({ sql }) => sql.includes("RETURNING job.job_id")).values[1], 20);
  const claimValues = statements.find(({ sql }) => sql.includes("RETURNING job.job_id")).values;
  assert.deepEqual(claimValues[3], testJobIds);
  assert.match(claimSql, /job_id = ANY\(\$4::bigint\[\]\)/);
  assert.match(claimSql, /lease_until/);
});

test("marks DONE only while matching lease is unexpired", async () => {
  let sql;
  const db = { async query(statement) { sql = statement; return { rowCount: 1 }; } };
  assert.equal(await markStorageCleanupDone(sampleJob, db), true);
  assert.match(sql, /lease_token = \$2/);
  assert.match(sql, /lease_until > CURRENT_TIMESTAMP/);
});

test("repository uses exponential retry delay and terminal attempt limit", async () => {
  const statements = [];
  const db = { async query(sql, values) { statements.push({ sql, values }); return { rowCount: 1 }; } };
  const before = Date.now();
  const retry = await markStorageCleanupFailed({ ...sampleJob, attempt_count: 2 }, new Error("temporary"), db, () => 0);
  assert.equal(retry.status, "RETRY");
  assert.ok(retry.retryAt.getTime() - before >= 30_000 - 100);
  assert.ok(retry.retryAt.getTime() - before <= 30_000 + 100);
  const terminal = await markStorageCleanupFailed({ ...sampleJob, attempt_count: 10 }, new Error("permanent"), db, () => 0);
  assert.equal(terminal.status, "FAILED");
  assert.equal(statements[0].values[2], "RETRY");
  assert.equal(statements[1].values[2], "FAILED");
  assert.match(statements[0].sql, /lease_until > CURRENT_TIMESTAMP/);
});

test("deletes a Storage object and marks job done", async () => {
  const calls = [];
  const summary = await processStorageCleanupBatch({
    repository: {
      claim: async () => [sampleJob],
      markDone: async (job) => { calls.push(["done", job.lease_token]); return true; },
      markFailed: async () => { throw new Error("unexpected"); },
    },
    storageClient: { storage: { from: () => ({ remove: async (keys) => { calls.push(["remove", keys]); return { data: [], error: null }; } }) } },
    logger: { error() {} },
  });
  assert.deepEqual(summary, { claimed: 1, deleted: 1, alreadyMissing: 0, retried: 0, failed: 0, skipped: 0 });
  assert.deepEqual(calls[0], ["remove", [sampleJob.storage_key]]);
  assert.deepEqual(calls[1], ["done", sampleJob.lease_token]);
});

test("never sends report-only orphan reconciliation jobs to Storage", async () => {
  let removeCalls = 0;
  let doneCalls = 0;
  let failedCalls = 0;
  const warnings = [];
  const summary = await processStorageCleanupBatch({
    repository: {
      claim: async () => [{ ...sampleJob, source: "ORPHAN_RECONCILIATION" }],
      markDone: async () => { doneCalls += 1; return true; },
      markFailed: async () => { failedCalls += 1; return { updated: true, status: "RETRY" }; },
      findKeys: async () => { throw new Error("metadata lookup must not guard orphan deletion"); },
    },
    storageClient: { storage: { from: () => ({ remove: async () => { removeCalls += 1; return { data: [], error: null }; } }) } },
    logger: { error() {}, warn: (...args) => warnings.push(args) },
  });
  assert.equal(removeCalls, 0);
  assert.equal(doneCalls, 0);
  assert.equal(failedCalls, 0);
  assert.equal(summary.skipped, 1);
  assert.equal(warnings.length, 1);
});

test("confirmed missing object is idempotent while auth/config errors retry", async () => {
  assert.equal(isConfirmedObjectMissing({ code: "ObjectNotFound" }), true);
  assert.equal(isConfirmedObjectMissing({ statusCode: "404", message: "Bucket not found" }), false);
  for (const error of [
    { code: "ObjectNotFound", message: "Object not found" },
    { statusCode: "401", message: "Invalid service role key" },
  ]) {
    let failed;
    const summary = await processStorageCleanupBatch({
      repository: {
        claim: async () => [sampleJob],
        markDone: async () => true,
        markFailed: async (_job, caught) => { failed = caught; return { updated: true, status: "RETRY" }; },
      },
      storageClient: { storage: { from: () => ({ remove: async () => ({ data: null, error }) }) } },
      logger: { error() {} },
    });
    if (error.code === "ObjectNotFound") assert.equal(summary.alreadyMissing, 1);
    else {
      assert.equal(summary.retried, 1);
      assert.equal(failed, error);
    }
  }
});

test("Storage exception retries and exhausted attempts become FAILED", async () => {
  let result;
  const summary = await processStorageCleanupBatch({
    repository: {
      claim: async () => [{ ...sampleJob, attempt_count: 10 }],
      markDone: async () => false,
      markFailed: async (_job, error) => { result = error.message; return { updated: true, status: "FAILED" }; },
    },
    storageClient: { storage: { from: () => ({ remove: async () => { throw new Error("network exception"); } }) } },
    logger: { error() {} },
  });
  assert.equal(summary.failed, 1);
  assert.equal(result, "network exception");
});
