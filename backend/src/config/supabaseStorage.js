import { createClient } from "@supabase/supabase-js";

export const ATTACHMENT_BUCKET = "wctr-attachments";
export const STORAGE_CLEANUP_TEST_BUCKET_NAME = "wctr-attachments-test";

// Normal application processes keep using the production bucket. Integration
// tests opt into the isolated bucket only by running with NODE_ENV=test and an
// exact, explicit bucket name; there is deliberately no test-to-production fallback.
export function getAttachmentBucket() {
  if (process.env.NODE_ENV === "test") {
    if (process.env.STORAGE_CLEANUP_TEST_BUCKET !== STORAGE_CLEANUP_TEST_BUCKET_NAME) {
      throw new Error("NODE_ENV=test requires STORAGE_CLEANUP_TEST_BUCKET=wctr-attachments-test.");
    }
    return STORAGE_CLEANUP_TEST_BUCKET_NAME;
  }
  return ATTACHMENT_BUCKET;
}

let storageClient;
let clientFactory = createClient;

export function getSupabaseStorageClient() {
  if (storageClient) return storageClient;

  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error("SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib dikonfigurasi di backend.");
  }

  storageClient = clientFactory(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return storageClient;
}

// Only used by isolated node:test cases; application code should use the configured client.
export function configureSupabaseStorageForTests(factory) {
  clientFactory = factory || createClient;
  storageClient = undefined;
}
