import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { createStorageCleanupRouter } from "../src/routes/storageCleanupRoutes.js";

async function withServer(callback, routes = createStorageCleanupRouter()) {
  const app = express();
  app.use("/api/internal", routes);
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
  });
  try { await callback(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise((resolve) => server.close(resolve)); }
}

test("cron endpoint rejects missing and invalid secrets before worker runs", async () => {
  process.env.CRON_SECRET = "test-secret-value";
  await withServer(async (base) => {
    const missing = await fetch(`${base}/api/internal/storage-cleanup`);
    assert.equal(missing.status, 401);
    const invalid = await fetch(`${base}/api/internal/storage-cleanup`, { headers: { Authorization: "Bearer wrong" } });
    assert.equal(invalid.status, 401);
  });
});

test("cron endpoint invokes bounded worker only for valid bearer secret", async () => {
  process.env.CRON_SECRET = "test-secret-value";
  let workerOptions;
  const router = createStorageCleanupRouter({
    runWorker: async (options) => { workerOptions = options; return { claimed: 0 }; },
    runOrphanScan: async () => ({ scanned: 0, candidates: [], automaticDeletionEnabled: false }),
  });
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/internal/storage-cleanup`, {
      headers: { Authorization: "Bearer test-secret-value" },
    });
    assert.equal(response.status, 200);
    assert.equal(workerOptions.limit, 20);
    assert.equal(workerOptions.timeBudgetMs, 20_000);
  }, router);
});
