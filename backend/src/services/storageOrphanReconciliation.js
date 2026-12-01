import { getAttachmentBucket, getSupabaseStorageClient } from "../config/supabaseStorage.js";
import { findAttachmentStorageKeys } from "../repositories/storageCleanupRepository.js";
import { validateAttachmentStorageKey } from "./fileService.js";

export const ORPHAN_GRACE_PERIOD_MS = 24 * 60 * 60 * 1000;

// Deliberately report-only. A listing and metadata lookup alone cannot lock out
// an in-flight upload's later metadata insert, so candidates are never enqueued
// or removed until upload/delete coordination is implemented.
export async function scanStorageOrphanCandidates({
  storageClient = getSupabaseStorageClient(),
  findKeys = findAttachmentStorageKeys,
  now = Date.now(),
  gracePeriodMs = ORPHAN_GRACE_PERIOD_MS,
  pageSize = 100,
} = {}) {
  const limit = Math.min(Math.max(pageSize, 1), 100);
  const keys = [];
  let scanned = 0;
  let offset = 0;
  while (true) {
    const { data, error } = await storageClient.storage
      .from(getAttachmentBucket())
      .list("", { limit, offset, sortBy: { column: "created_at", order: "asc" } });
    if (error) throw error;
    const page = data || [];
    scanned += page.length;
    for (const item of page) {
      if (!item?.name || !item.created_at) continue;
      const createdAt = new Date(item.created_at).getTime();
      if (!Number.isFinite(createdAt) || now - createdAt < gracePeriodMs) continue;
      try { validateAttachmentStorageKey(item.name); } catch { continue; }
      keys.push(item.name);
    }
    if (page.length < limit) break;
    offset += page.length;
  }

  // If any page or metadata lookup fails, reject the entire scan. Candidates
  // are never deleted or enqueued by this report-only process.
  const referencedKeys = new Set(await findKeys(keys));
  return {
    scanned,
    candidates: keys.filter((key) => !referencedKeys.has(key)),
    automaticDeletionEnabled: false,
  };
}
