import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { configureSupabaseStorageForTests } from "../src/config/supabaseStorage.js";
import {
  configureFileServiceForTests,
  createAttachmentUploadIntents,
  createStoredAttachmentDownloadUrl,
  finalizeAttachmentUploads,
} from "../src/services/fileService.js";

const validPdf = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF");
const tokenSecret = "unit-test-secret-with-more-than-32-characters";
let objects;
let savedRows;
let cleanupJobs;
let signedDownloadKey;

function makeStorageClient() {
  return {
    storage: {
      from(bucket) {
        assert.equal(bucket, "wctr-attachments");
        return {
          async createSignedUploadUrl(key, options) {
            assert.equal(options.upsert, false);
            return {
              data: {
                token: "storage-upload-token",
                signedUrl: `/storage/v1/object/upload/sign/wctr-attachments/${key}?token=storage-upload-token`,
              },
              error: null,
            };
          },
          async info(key) {
            const body = objects.get(key);
            return body
              ? { data: { size: body.length }, error: null }
              : { data: null, error: new Error("not found") };
          },
          async download(key) {
            const body = objects.get(key);
            return body
              ? { data: new Blob([body]), error: null }
              : { data: null, error: new Error("not found") };
          },
          async createSignedUrl(key, expiresIn, options) {
            signedDownloadKey = key;
            assert.equal(expiresIn, 60);
            assert.equal(options.download, "report.pdf");
            return { data: { signedUrl: `https://unit-test.supabase.co/signed/${key}` }, error: null };
          },
        };
      },
    },
  };
}

beforeEach(() => {
  objects = new Map();
  savedRows = [];
  cleanupJobs = [];
  signedDownloadKey = null;
  process.env.SUPABASE_URL = "https://unit-test.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-only-backend-key";
  process.env.ATTACHMENT_UPLOAD_TOKEN_SECRET = tokenSecret;
  configureSupabaseStorageForTests(() => makeStorageClient());
  configureFileServiceForTests({
    findAttachment: async (_documentId, _attachmentId) => ({
      document_id: 41,
      file_name: "report.pdf",
      storage_key: "550e8400-e29b-41d4-a716-446655440000.pdf",
      mime_type: "application/pdf",
      file_size: validPdf.length,
    }),
    findAttachmentsByKeys: async (keys) => savedRows.filter((row) => keys.includes(row.storage_key)),
    createRecords: async (rows) => {
      savedRows = rows.map((row, index) => ({
        document_id: row.documentId,
        file_name: row.fileName,
        storage_key: row.storageKey,
        mime_type: row.mimeType,
        file_size: row.fileSize,
        file_attachment_id: index + 1,
      }));
      return savedRows;
    },
    enqueueCleanupJobs: async (jobs) => {
      cleanupJobs.push(...jobs);
      return { created: jobs, reactivated: [], alreadyAvailable: [] };
    },
  });
});

test("direct upload issues user/document-bound URL and validates actual bytes before metadata insert", async () => {
  const [intent] = await createAttachmentUploadIntents(41, 8, [
    { fileName: "report.pdf", fileSize: validPdf.length },
  ]);
  const key = intent.uploadUrl.match(/([0-9a-f-]{36}\.pdf)\?/i)?.[1];
  assert.ok(key);
  objects.set(key, validPdf);

  const rows = await finalizeAttachmentUploads(41, 8, [intent.ticket]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].storage_key, key);
  assert.equal(rows[0].file_name, "report.pdf");
  assert.equal(cleanupJobs.length, 0);
});

test("direct upload ticket cannot be finalized for another user", async () => {
  const [intent] = await createAttachmentUploadIntents(41, 8, [
    { fileName: "report.pdf", fileSize: validPdf.length },
  ]);
  await assert.rejects(
    finalizeAttachmentUploads(41, 9, [intent.ticket]),
    { statusCode: 403 }
  );
  assert.equal(savedRows.length, 0);
});

test("failed validation schedules delayed cleanup instead of racing the live signed upload URL", async () => {
  const [intent] = await createAttachmentUploadIntents(41, 8, [
    { fileName: "report.pdf", fileSize: validPdf.length },
  ]);
  const key = intent.uploadUrl.match(/([0-9a-f-]{36}\.pdf)\?/i)?.[1];
  objects.set(key, Buffer.from("not a pdf"));

  await assert.rejects(finalizeAttachmentUploads(41, 8, [intent.ticket]));
  assert.equal(cleanupJobs.length, 1);
  assert.equal(cleanupJobs[0].storageKey, key);
  assert.ok(cleanupJobs[0].availableAt instanceof Date);
  assert.ok(cleanupJobs[0].availableAt.getTime() > Date.now() + 2 * 60 * 60 * 1000);
});

test("download URL is short lived and only created for the metadata key", async () => {
  const result = await createStoredAttachmentDownloadUrl(41, 2);
  assert.equal(signedDownloadKey, "550e8400-e29b-41d4-a716-446655440000.pdf");
  assert.match(result.signedUrl, /^https:\/\/unit-test\.supabase\.co\//);
});
