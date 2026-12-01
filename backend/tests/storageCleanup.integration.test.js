import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import dotenv from "dotenv";
import pg from "pg";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const loadedEnv = dotenv.config({
  path: resolve(dirname(fileURLToPath(import.meta.url)), "../.env.test.local"),
  override: true,
});
const testConfig = loadedEnv.parsed || {};
const connectionString = testConfig.STORAGE_CLEANUP_TEST_DATABASE_URL;
if (connectionString) {
  const target = new URL(connectionString);
  if (
    !["postgres:", "postgresql:"].includes(target.protocol) ||
    decodeURIComponent(target.pathname.replace(/^\//, "")) !== "wctr_archive_test" ||
    !["localhost", "127.0.0.1", "::1"].includes(target.hostname)
  ) {
    throw new Error("Storage cleanup integration test is restricted to local wctr_archive_test.");
  }
  if (testConfig.STORAGE_CLEANUP_TEST_BUCKET !== "wctr-attachments-test") {
    throw new Error("Storage cleanup integration test requires STORAGE_CLEANUP_TEST_BUCKET=wctr-attachments-test.");
  }
}
const { claimStorageCleanupJobs } = await import("../src/repositories/storageCleanupRepository.js");
const integrationTest = (name, callback) => test(name, { skip: !connectionString }, callback);

integrationTest("two PostgreSQL workers do not claim the same cleanup row", async () => {
  const { Pool } = pg;
  const pool = new Pool({ connectionString });
  const keys = [randomUUID(), randomUUID()].map((id) => `${id}.pdf`);
  let ids = [];
  try {
    const database = await pool.query("SELECT current_database() AS name");
    assert.equal(database.rows[0].name, "wctr_archive_test", "Use the dedicated local test database.");
    const bucketConstraint = await pool.query(
      `SELECT pg_get_constraintdef(oid) AS definition
         FROM pg_constraint
        WHERE conrelid = 'storage_cleanup_job'::regclass
          AND conname = 'storage_cleanup_job_bucket_check'`
    );
    assert.match(
      bucketConstraint.rows[0]?.definition || "",
      /wctr-attachments-test/,
      "Apply tests/setup-storage-cleanup-test.sql to wctr_archive_test before running this test."
    );
    const inserted = await pool.query(
      `INSERT INTO storage_cleanup_job (bucket, storage_key, source)
       VALUES ('wctr-attachments-test', $1, 'UPLOAD_COMPENSATION'),
              ('wctr-attachments-test', $2, 'UPLOAD_COMPENSATION')
       RETURNING job_id`, keys
    );
    ids = inserted.rows.map((row) => row.job_id);
    const [first, second] = await Promise.all([
      claimStorageCleanupJobs({ limit: 1, jobIds: ids }, pool),
      claimStorageCleanupJobs({ limit: 1, jobIds: ids }, pool),
    ]);
    const claimedKeys = [...first, ...second].map((row) => row.storage_key);
    assert.equal(new Set(claimedKeys).size, claimedKeys.length);
    assert.ok(claimedKeys.every((key) => keys.includes(key)));
  } finally {
    if (ids.length) await pool.query("DELETE FROM storage_cleanup_job WHERE job_id = ANY($1::bigint[])", [ids]);
    await pool.end();
  }
});
