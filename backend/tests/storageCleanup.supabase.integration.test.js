import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { getSupabaseStorageClient } from "../src/config/supabaseStorage.js";

const testEnv = dotenv.config({
  path: resolve(dirname(fileURLToPath(import.meta.url)), "../.env.test.local"),
  override: true,
});
const testConfig = testEnv.parsed || {};
const enabled = testConfig.STORAGE_CLEANUP_TEST_SUPABASE === "true" &&
  testConfig.SUPABASE_STORAGE_TEST_NONPRODUCTION === "true";
if (enabled) {
  if (testConfig.STORAGE_CLEANUP_TEST_BUCKET !== "wctr-attachments-test") {
    throw new Error("Supabase integration test requires STORAGE_CLEANUP_TEST_BUCKET=wctr-attachments-test.");
  }
  if (!testConfig.SUPABASE_URL || !testConfig.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Supabase integration test requires credentials from backend/.env.test.local.");
  }
  process.env.SUPABASE_URL = testConfig.SUPABASE_URL;
  process.env.SUPABASE_SERVICE_ROLE_KEY = testConfig.SUPABASE_SERVICE_ROLE_KEY;
  process.env.STORAGE_CLEANUP_TEST_BUCKET = testConfig.STORAGE_CLEANUP_TEST_BUCKET;
}

test("Supabase private bucket upload and cleanup integration", { skip: !enabled }, async () => {
  const testBucket = testConfig.STORAGE_CLEANUP_TEST_BUCKET;
  const client = getSupabaseStorageClient();
  const key = `${randomUUID()}.pdf`;
  const body = Buffer.from("%PDF-1.4\n% WCTR isolated integration test\n%%EOF\n");
  try {
    const uploaded = await client.storage.from(testBucket).upload(key, body, {
      contentType: "application/pdf", upsert: false,
    });
    assert.equal(uploaded.error, null, uploaded.error?.message);
    const deleted = await client.storage.from(testBucket).remove([key]);
    assert.equal(deleted.error, null, deleted.error?.message);
  } finally {
    await client.storage.from(testBucket).remove([key]);
  }
});
