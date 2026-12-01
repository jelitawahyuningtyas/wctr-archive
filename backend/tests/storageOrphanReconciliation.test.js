import assert from "node:assert/strict";
import test from "node:test";
import { ORPHAN_GRACE_PERIOD_MS, scanStorageOrphanCandidates } from "../src/services/storageOrphanReconciliation.js";

const oldDate = new Date(Date.now() - ORPHAN_GRACE_PERIOD_MS - 1000).toISOString();

test("reports only old valid orphan candidates and never deletes/enqueues", async () => {
  const calls = [];
  const result = await scanStorageOrphanCandidates({
    now: Date.now(),
    pageSize: 500,
    storageClient: { storage: { from: (bucket) => ({ list: async (prefix, options) => {
      calls.push([bucket, prefix, options.limit]);
      return { data: [
        { name: "9a128e01-c2b3-4ba3-9f06-3cf01b54e88d.pdf", created_at: oldDate },
        { name: "0a128e01-c2b3-4ba3-9f06-3cf01b54e88d.pdf", created_at: new Date().toISOString() },
        { name: "folder", created_at: oldDate },
      ], error: null };
    } }) } },
    findKeys: async (keys) => { assert.equal(keys.length, 1); return []; },
  });
  assert.equal(result.scanned, 3);
  assert.deepEqual(result.candidates, ["9a128e01-c2b3-4ba3-9f06-3cf01b54e88d.pdf"]);
  assert.equal(result.automaticDeletionEnabled, false);
  assert.equal(calls[0][2], 100);
});

test("aborts reconciliation when metadata database lookup fails", async () => {
  await assert.rejects(scanStorageOrphanCandidates({
    storageClient: { storage: { from: () => ({ list: async () => ({ data: [{ name: "9a128e01-c2b3-4ba3-9f06-3cf01b54e88d.pdf", created_at: oldDate }], error: null }) }) } },
    findKeys: async () => { throw new Error("database unavailable"); },
  }), /database unavailable/);
});

test("does not report objects that are referenced by PostgreSQL metadata", async () => {
  const key = "9a128e01-c2b3-4ba3-9f06-3cf01b54e88d.pdf";
  const result = await scanStorageOrphanCandidates({
    storageClient: { storage: { from: () => ({ list: async () => ({ data: [{ name: key, created_at: oldDate }], error: null }) }) } },
    findKeys: async (keys) => keys,
  });
  assert.deepEqual(result.candidates, []);
  assert.equal(result.automaticDeletionEnabled, false);
});

test("paginates through more than 100 objects and checks all eligible metadata", async () => {
  const keys = Array.from({ length: 205 }, (_, index) => {
    const hex = index.toString(16).padStart(8, "0");
    return `${hex}-c2b3-4ba3-9f06-3cf01b54e88d.pdf`;
  });
  const pages = [];
  const result = await scanStorageOrphanCandidates({
    now: Date.now(),
    pageSize: 100,
    storageClient: { storage: { from: () => ({ list: async (_prefix, options) => {
      pages.push(options.offset);
      const data = keys.slice(options.offset, options.offset + options.limit)
        .map((name) => ({ name, created_at: oldDate }));
      return { data, error: null };
    } }) } },
    findKeys: async (foundKeys) => foundKeys.slice(0, 2),
  });
  assert.deepEqual(pages, [0, 100, 200]);
  assert.equal(result.scanned, 205);
  assert.equal(result.candidates.length, 203);
  assert.equal(result.automaticDeletionEnabled, false);
});

test("fails the entire report when a later Storage page fails", async () => {
  let call = 0;
  let metadataLookupCalls = 0;
  await assert.rejects(scanStorageOrphanCandidates({
    pageSize: 1,
    storageClient: { storage: { from: () => ({ list: async () => {
      call += 1;
      if (call === 1) return { data: [{ name: "9a128e01-c2b3-4ba3-9f06-3cf01b54e88d.pdf", created_at: oldDate }], error: null };
      return { data: null, error: new Error("page two unavailable") };
    } }) } },
    findKeys: async () => { metadataLookupCalls += 1; return []; },
  }), /page two unavailable/);
  assert.equal(call, 2);
  assert.equal(metadataLookupCalls, 0);
});
