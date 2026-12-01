import assert from "node:assert/strict";
import test from "node:test";
import { ATTACHMENT_BUCKET, getAttachmentBucket } from "../src/config/supabaseStorage.js";

test("normal application continues to resolve the production attachment bucket", () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousTestBucket = process.env.STORAGE_CLEANUP_TEST_BUCKET;
  try {
    process.env.NODE_ENV = "development";
    process.env.STORAGE_CLEANUP_TEST_BUCKET = "wctr-attachments-test";
    assert.equal(ATTACHMENT_BUCKET, "wctr-attachments");
    assert.equal(getAttachmentBucket(), "wctr-attachments");
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousTestBucket === undefined) delete process.env.STORAGE_CLEANUP_TEST_BUCKET;
    else process.env.STORAGE_CLEANUP_TEST_BUCKET = previousTestBucket;
  }
});

test("test mode fails closed unless the exact isolated bucket is configured", () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousTestBucket = process.env.STORAGE_CLEANUP_TEST_BUCKET;
  try {
    process.env.NODE_ENV = "test";
    delete process.env.STORAGE_CLEANUP_TEST_BUCKET;
    assert.throws(() => getAttachmentBucket(), /STORAGE_CLEANUP_TEST_BUCKET=wctr-attachments-test/);
    process.env.STORAGE_CLEANUP_TEST_BUCKET = "wctr-attachments";
    assert.throws(() => getAttachmentBucket(), /STORAGE_CLEANUP_TEST_BUCKET=wctr-attachments-test/);
    process.env.STORAGE_CLEANUP_TEST_BUCKET = "wctr-attachments-test";
    assert.equal(getAttachmentBucket(), "wctr-attachments-test");
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousTestBucket === undefined) delete process.env.STORAGE_CLEANUP_TEST_BUCKET;
    else process.env.STORAGE_CLEANUP_TEST_BUCKET = previousTestBucket;
  }
});
