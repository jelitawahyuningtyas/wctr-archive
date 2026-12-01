import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import {
  configureSupabaseStorageForTests,
} from "../src/config/supabaseStorage.js";
import {
  configureFileServiceForTests,
  deleteStoredAttachments,
  getStoredAttachmentForDownload,
  storeAttachments,
} from "../src/services/fileService.js";

const pdf = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF");
let objects;
let removed;
let uploadCount;
let failRemove;
let throwRemove;
let failSecondUpload;

function makeStorageClient() {
  return {
    storage: {
      from(bucket) {
        assert.equal(bucket, "wctr-attachments");
        return {
          async upload(key, body, options) {
            uploadCount += 1;
            assert.equal(options.upsert, false);
            if (failSecondUpload && uploadCount === 2) {
              return { error: new Error("simulated upload failure") };
            }
            objects.set(key, Buffer.from(body));
            return { data: { path: key }, error: null };
          },
          async download(key) {
            const body = objects.get(key);
            return body
              ? { data: new Blob([body]), error: null }
              : { data: null, error: new Error("not found") };
          },
          async remove(keys) {
            removed.push(...keys);
            if (throwRemove) throw new Error("simulated network exception");
            if (failRemove) return { data: null, error: new Error("simulated remove failure") };
            for (const key of keys) objects.delete(key);
            return { data: keys.map((name) => ({ name })), error: null };
          },
        };
      },
    },
  };
}

beforeEach(() => {
  objects = new Map();
  removed = [];
  uploadCount = 0;
  failRemove = false;
  throwRemove = false;
  failSecondUpload = false;
  process.env.SUPABASE_URL = "https://unit-test.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "unit-test-only-key";
  configureSupabaseStorageForTests(() => makeStorageClient());
  configureFileServiceForTests();
});

test("uploads validated file to private bucket and records UUID metadata", async () => {
  let records;
  configureFileServiceForTests({
    createRecords: async (items) => {
      records = items;
      return items.map((item, index) => ({ ...item, file_attachment_id: index + 1 }));
    },
  });

  const result = await storeAttachments(42, [
    { originalname: "proposal.pdf", mimetype: "application/pdf", size: pdf.length, buffer: pdf },
  ]);

  assert.equal(result.length, 1);
  assert.equal(records[0].documentId, 42);
  assert.equal(records[0].fileName, "proposal.pdf");
  assert.match(records[0].storageKey, /^[0-9a-f-]{36}\.pdf$/i);
  assert.equal(records[0].mimeType, "application/pdf");
  assert.deepEqual(objects.get(records[0].storageKey), pdf);
});

test("removes uploaded objects if PostgreSQL metadata insert fails", async () => {
  configureFileServiceForTests({ createRecords: async () => { throw new Error("database unavailable"); } });
  await assert.rejects(
    storeAttachments(42, [
      { originalname: "proposal.pdf", size: pdf.length, buffer: pdf },
    ]),
    /database unavailable/
  );
  assert.equal(objects.size, 0);
  assert.equal(removed.length, 1);
});

test("attempts compensation for every key if a multi-file upload partially fails", async () => {
  failSecondUpload = true;
  const makeFile = (name) => ({ originalname: name, size: pdf.length, buffer: pdf });
  await assert.rejects(storeAttachments(42, [makeFile("one.pdf"), makeFile("two.pdf")]), /simulated upload failure/);
  assert.equal(removed.length, 2);
  assert.equal(objects.size, 0);
});

test("preserves the original upload error and logs all keys when compensation throws", async () => {
  failRemove = true;
  throwRemove = true;
  let attemptedJobs;
  configureFileServiceForTests({ createRecords: async () => { throw new Error("metadata insert failed"); } });
  configureFileServiceForTests({
    createRecords: async () => { throw new Error("metadata insert failed"); },
    enqueueCleanupJobs: async (jobs) => { attemptedJobs = jobs; throw new Error("database unavailable"); },
  });
  const originalError = console.error;
  const logged = [];
  console.error = (...items) => logged.push(items);
  try {
    await assert.rejects(
      storeAttachments(42, [{ originalname: "proposal.pdf", size: pdf.length, buffer: pdf }]),
      /metadata insert failed/
    );
  } finally {
    console.error = originalError;
  }
  assert.match(String(logged[0][0]), /compensation failed/);
  assert.equal(logged[0][1].bucket, "wctr-attachments");
  assert.equal(logged[0][1].storageKeys.length, 1);
  assert.equal(logged[0][1].originalError, "metadata insert failed");
  assert.equal(logged[0][1].cleanupJobsQueued, 0);
  assert.equal(logged[0][1].cleanupJobsCreated, 0);
  assert.equal(logged[0][1].cleanupJobsReactivated, 0);
  assert.equal(logged[0][1].cleanupJobsAlreadyAvailable, 0);
  assert.equal(logged[0][1].enqueueFailed, true);
  assert.equal(logged[0][1].enqueueError, "database unavailable");
  assert.ok(logged[0][1].correlationId);
  assert.equal(attemptedJobs[0].source, "UPLOAD_COMPENSATION");
});

test("enqueues a durable compensation job when direct Storage removal returns an error", async () => {
  failRemove = true;
  configureFileServiceForTests({
    createRecords: async () => { throw new Error("metadata insert failed"); },
    enqueueCleanupJobs: async (jobs) => ({ created: [{ job_id: 1, storage_key: jobs[0].storageKey }], reactivated: [], alreadyAvailable: [] }),
  });
  const logs = [];
  const originalError = console.error;
  console.error = (...items) => logs.push(items);
  try {
    await assert.rejects(
      storeAttachments(42, [{ originalname: "proposal.pdf", size: pdf.length, buffer: pdf }]),
      /metadata insert failed/
    );
  } finally {
    console.error = originalError;
  }
  assert.equal(logs.length, 1);
  assert.equal(logs[0][1].cleanupJobsQueued, 1);
  assert.equal(logs[0][1].cleanupJobsCreated, 1);
  assert.equal(logs[0][1].cleanupJobsReactivated, 0);
  assert.equal(logs[0][1].cleanupJobsAlreadyAvailable, 0);
  assert.equal(logs[0][1].enqueueFailed, false);
  assert.equal(logs[0][1].storageKeys.length, 1);
});

test("downloads from Storage only after metadata lookup supplies a validated key", async () => {
  const key = "9a128e01-c2b3-4ba3-9f06-3cf01b54e88d.pdf";
  objects.set(key, pdf);
  configureFileServiceForTests({
    findAttachment: async () => ({ file_attachment_id: 8, file_name: "asli.pdf", storage_key: key }),
  });
  const result = await getStoredAttachmentForDownload(42, 8);
  assert.equal(result.attachment.file_name, "asli.pdf");
  assert.deepEqual(Buffer.from(await result.file.arrayBuffer()), pdf);
});

test("returns Storage deletion failures for caller reconciliation", async () => {
  failRemove = true;
  const key = "9a128e01-c2b3-4ba3-9f06-3cf01b54e88d.pdf";
  const failures = await deleteStoredAttachments([key]);
  assert.equal(failures.length, 1);
  assert.deepEqual(failures[0].keys, [key]);
});

test("returns thrown Storage delete exceptions with bucket and keys", async () => {
  throwRemove = true;
  const key = "9a128e01-c2b3-4ba3-9f06-3cf01b54e88d.pdf";
  const failures = await deleteStoredAttachments([key]);
  assert.equal(failures.length, 1);
  assert.equal(failures[0].bucket, "wctr-attachments");
  assert.deepEqual(failures[0].keys, [key]);
  assert.match(failures[0].error.message, /network exception/);
});
