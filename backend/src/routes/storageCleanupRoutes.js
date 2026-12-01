import { timingSafeEqual } from "node:crypto";
import { Router } from "express";
import { processStorageCleanupBatch } from "../services/storageCleanupWorker.js";
import { scanStorageOrphanCandidates } from "../services/storageOrphanReconciliation.js";

function hasValidCronSecret(request) {
  const expected = process.env.CRON_SECRET;
  const authorization = request.get("authorization") || "";
  const supplied = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!expected || !supplied) return false;
  const expectedBuffer = Buffer.from(expected);
  const suppliedBuffer = Buffer.from(supplied);
  return expectedBuffer.length === suppliedBuffer.length && timingSafeEqual(expectedBuffer, suppliedBuffer);
}

export function createStorageCleanupRouter({ runWorker, runOrphanScan } = {}) {
  const router = Router();
  router.get("/storage-cleanup", async (request, response) => {
    if (!hasValidCronSecret(request)) {
      return response.status(401).json({ status: "error", message: "Unauthorized." });
    }
    try {
      const cleanup = await (runWorker || processStorageCleanupBatch)({ limit: 20, timeBudgetMs: 20_000 });
      let orphanScan;
      try {
        orphanScan = await (runOrphanScan || scanStorageOrphanCandidates)({ pageSize: 100 });
        if (orphanScan.candidates.length) {
          console.warn("Storage orphan candidates found; automatic deletion is disabled pending upload coordination:", {
            count: orphanScan.candidates.length,
            storageKeys: orphanScan.candidates,
          });
        }
      } catch (error) {
        console.error("Storage orphan scan aborted:", { error: error.message });
        orphanScan = { unavailable: true, automaticDeletionEnabled: false };
      }
      return response.status(200).json({
        status: "ok",
        cleanup,
        orphanScan: {
          scanned: orphanScan.scanned ?? 0,
          candidateCount: orphanScan.candidates?.length ?? 0,
          unavailable: orphanScan.unavailable ?? false,
          automaticDeletionEnabled: false,
        },
      });
    } catch (error) {
      console.error("Storage cleanup worker invocation failed:", { error: error.message });
      return response.status(503).json({ status: "error", message: "Storage cleanup worker gagal." });
    }
  });
  return router;
}

export default createStorageCleanupRouter();
