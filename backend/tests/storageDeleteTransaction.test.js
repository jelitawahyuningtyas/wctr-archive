import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { deleteDocumentByOwner } from "../src/repositories/documentRepository.js";

const key = "9a128e01-c2b3-4ba3-9f06-3cf01b54e88d.pdf";
function makePool({ commitFails = false, insertFails = false, ownerExists = true, attachments = true } = {}) {
  const queries = [];
  const client = {
    async query(sql, values = []) {
      queries.push(sql);
      if (sql === "BEGIN" || sql === "ROLLBACK" || sql === "COMMIT") {
        if (sql === "COMMIT" && commitFails) throw new Error("simulated commit failure");
        return { rowCount: 1, rows: [] };
      }
      if (sql.includes("SELECT document_id FROM document")) return { rowCount: ownerExists ? 1 : 0, rows: ownerExists ? [{ document_id: 77 }] : [] };
      if (sql.includes("SELECT file_attachment_id, storage_key")) return { rowCount: attachments ? 1 : 0, rows: attachments ? [{ file_attachment_id: 9, storage_key: key }] : [] };
      if (sql.includes("INSERT INTO storage_cleanup_job")) {
        if (insertFails) throw new Error("outbox unavailable");
        return { rowCount: 1, rows: [{
          job_id: 3,
          bucket: values[0],
          storage_key: values[1],
          status: "PENDING",
          inserted: true,
        }] };
      }
      if (sql.includes("SELECT job_id, bucket, storage_key, status")) return { rowCount: 0, rows: [] };
      if (sql.includes("DELETE FROM document")) return { rowCount: 1, rows: [] };
      throw new Error(`Unexpected SQL in test: ${sql}`);
    },
    release() {},
  };
  return { queries, async connect() { return client; } };
}

beforeEach(() => {
});

test("enqueues cleanup and deletes document in one PostgreSQL transaction", async () => {
  const pool = makePool();
  const result = await deleteDocumentByOwner(77, 11, pool);
  assert.equal(result.cleanupJobsQueued, 1);
  assert.ok(pool.queries.indexOf("BEGIN") < pool.queries.findIndex((sql) => sql.includes("INSERT INTO storage_cleanup_job")));
  assert.ok(pool.queries.findIndex((sql) => sql.includes("INSERT INTO storage_cleanup_job")) < pool.queries.findIndex((sql) => sql.includes("DELETE FROM document")));
  assert.ok(pool.queries.includes("COMMIT"));
});

test("rolls back document deletion if enqueue fails", async () => {
  const pool = makePool({ insertFails: true });
  await assert.rejects(deleteDocumentByOwner(77, 11, pool), /outbox unavailable/);
  assert.ok(pool.queries.includes("ROLLBACK"));
  assert.equal(pool.queries.some((sql) => sql.includes("DELETE FROM document")), false);
});

test("rolls back database transaction if commit fails after enqueue and delete", async () => {
  const pool = makePool({ commitFails: true });
  await assert.rejects(deleteDocumentByOwner(77, 11, pool), /simulated commit failure/);
  assert.ok(pool.queries.includes("ROLLBACK"));
  assert.ok(pool.queries.some((sql) => sql.includes("INSERT INTO storage_cleanup_job")));
  assert.ok(pool.queries.some((sql) => sql.includes("DELETE FROM document")));
});

test("does not enqueue or delete if document is not owned by the user", async () => {
  const pool = makePool({ ownerExists: false });
  assert.equal(await deleteDocumentByOwner(77, 99, pool), null);
  assert.equal(pool.queries.some((sql) => sql.includes("INSERT INTO storage_cleanup_job")), false);
  assert.equal(pool.queries.some((sql) => sql.includes("DELETE FROM document")), false);
});

test("deletes a document without attachments using an empty enqueue result", async () => {
  const pool = makePool({ attachments: false });
  const result = await deleteDocumentByOwner(77, 11, pool);
  assert.equal(result.cleanupJobsQueued, 0);
  assert.equal(pool.queries.some((sql) => sql.includes("INSERT INTO storage_cleanup_job")), false);
  assert.ok(pool.queries.some((sql) => sql.includes("DELETE FROM document")));
  assert.ok(pool.queries.includes("COMMIT"));
});
