import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import test, { after, before } from "node:test";
import dotenv from "dotenv";

const TEST_BUCKET = "wctr-attachments-test";
const TEST_DATABASE = "wctr_archive_test";
const testEnvPath = resolve(dirname(fileURLToPath(import.meta.url)), "../.env.test.local");
const loadedEnv = dotenv.config({ path: testEnvPath, override: true });
if (loadedEnv.error) throw new Error("Access integration test requires backend/.env.test.local.");
const testConfig = loadedEnv.parsed;

const testDatabaseUrl = testConfig?.STORAGE_CLEANUP_TEST_DATABASE_URL;
const testBucket = testConfig?.STORAGE_CLEANUP_TEST_BUCKET;
if (testBucket !== TEST_BUCKET) {
  throw new Error("Access integration test requires STORAGE_CLEANUP_TEST_BUCKET=wctr-attachments-test.");
}
if (testConfig.STORAGE_CLEANUP_TEST_SUPABASE !== "true" || testConfig.SUPABASE_STORAGE_TEST_NONPRODUCTION !== "true") {
  throw new Error("Access integration test requires both Supabase non-production opt-in flags.");
}
if (!testConfig.SUPABASE_URL || !testConfig.SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error("Access integration test requires server-side Supabase test credentials.");
}

let databaseUrl;
try {
  databaseUrl = new URL(testDatabaseUrl);
} catch {
  throw new Error("STORAGE_CLEANUP_TEST_DATABASE_URL must be a PostgreSQL connection URL.");
}
const databaseName = decodeURIComponent(databaseUrl.pathname.replace(/^\//, ""));
if (
  !["postgres:", "postgresql:"].includes(databaseUrl.protocol) ||
  databaseName !== TEST_DATABASE ||
  !["localhost", "127.0.0.1", "::1"].includes(databaseUrl.hostname)
) {
  throw new Error("Access integration test is restricted to local PostgreSQL database wctr_archive_test.");
}
if (!databaseUrl.username || !databaseUrl.password) {
  throw new Error("STORAGE_CLEANUP_TEST_DATABASE_URL must include dedicated test database credentials.");
}

// The application pool reads DB_* variables. Populate them only from the
// validated test URL; never fall back to backend/.env or TEST_API_BASE_URL.
process.env.NODE_ENV = "test";
process.env.DB_HOST = databaseUrl.hostname;
process.env.DB_PORT = String(databaseUrl.port || 5432);
process.env.DB_NAME = databaseName;
process.env.DB_USER = decodeURIComponent(databaseUrl.username);
process.env.DB_PASSWORD = decodeURIComponent(databaseUrl.password);
process.env.SUPABASE_URL = testConfig.SUPABASE_URL;
process.env.SUPABASE_SERVICE_ROLE_KEY = testConfig.SUPABASE_SERVICE_ROLE_KEY;
process.env.STORAGE_CLEANUP_TEST_BUCKET = testBucket;
process.env.SESSION_SECRET = randomUUID() + randomUUID();
process.env.FRONTEND_ORIGIN = "http://127.0.0.1";

const [{ default: pool }, { default: app }, { getAttachmentBucket, getSupabaseStorageClient }] = await Promise.all([
  import("../src/config/database.js"),
  import("../src/app.js"),
  import("../src/config/supabaseStorage.js"),
]);

const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
const password = "Integration-Test-Password-2026!";
const testUsers = [];
const testSessions = [];
const testStorageKeys = new Set();
const TEST_ATTACHMENT_KEY_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(pdf|doc|docx|xls|xlsx|jpg|jpeg|png)$/i;
let server;
let API = "";
let documentId = "";

async function request(path, { method = "GET", body, cookie = "", headers = {} } = {}) {
  const requestHeaders = new Headers(headers);
  if (cookie) requestHeaders.set("Cookie", cookie);
  const response = await fetch(`${API}${path}`, { method, body, headers: requestHeaders });
  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json") ? await response.json() : await response.arrayBuffer();
  return { response, data };
}

async function jsonRequest(path, payload, cookie = "", method = "POST") {
  return request(path, { method, cookie, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
}

async function createAccount(teamId, index) {
  const username = `int_${suffix}_${index}`;
  const email = `${username}@example.test`;
  const signup = await jsonRequest("/api/auth/signup", { username, email, password, teamId });
  assert.equal(signup.response.status, 201, signup.data.message);
  testUsers.push(username);
  const login = await jsonRequest("/api/auth/login", { username, password, teamId });
  assert.equal(login.response.status, 200, login.data.message);
  const cookie = login.response.headers.get("set-cookie")?.split(";")[0];
  assert.ok(cookie, "login should set the session cookie");
  testSessions.push(cookie);
  return { username, teamId, cookie };
}

async function rememberTestDocumentAttachmentKeys(id, ownerUsername) {
  // The public upload response intentionally omits storage_key. Read it from
  // PostgreSQL by this run's unique document and owner after each successful
  // upload, while the metadata still exists.
  const result = await pool.query(
    `SELECT attachment.storage_key
       FROM file_attachment AS attachment
       JOIN document ON document.document_id = attachment.document_id
       JOIN users ON users.user_id = document.created_by
      WHERE document.document_id = $1 AND users.user_name = $2`,
    [id, ownerUsername]
  );
  assert.ok(result.rows.length > 0, "uploaded attachments should have persisted metadata");
  for (const { storage_key: key } of result.rows) {
    assert.match(key, TEST_ATTACHMENT_KEY_PATTERN, "attachment metadata must contain a generated UUID storage key");
    testStorageKeys.add(key);
  }
}

before(async () => {
  const database = await pool.query("SELECT current_database() AS name");
  assert.equal(database.rows[0].name, TEST_DATABASE, "refuse seed setup outside the dedicated test database");
  const referenceSeed = await readFile(new URL("../seeds/001_initial_reference_data.sql", import.meta.url), "utf8");
  await pool.query(referenceSeed);

  await new Promise((resolveListen, reject) => {
    server = app.listen(0, "127.0.0.1", () => resolveListen());
    server.once("error", reject);
  });
  API = `http://127.0.0.1:${server.address().port}`;
  const health = await request("/api/health/db");
  assert.equal(health.response.status, 200, "test backend must connect to the dedicated test database");
  assert.equal(health.data.database, TEST_DATABASE, "refuse to run against a non-test database");
  // Resolve the configured test bucket only after database, bucket and opt-ins
  // have all been validated. This also fails closed if app config regresses.
  assert.equal(getAttachmentBucket(), TEST_BUCKET, "application attachment operations must target only the test bucket");
  const storage = getSupabaseStorageClient().storage.from(getAttachmentBucket());
  assert.ok(storage, "test Storage client should be configured for the isolated bucket");
});

after(async () => {
  try {
    await Promise.all(testSessions.map((cookie) => request("/api/auth/logout", { method: "POST", cookie }).catch(() => {})));

    const userResult = testUsers.length
      ? await pool.query("SELECT user_id FROM users WHERE user_name = ANY($1::text[])", [testUsers])
      : { rows: [] };
    const userIds = userResult.rows.map((row) => row.user_id);
    const ownedDocuments = userIds.length
      ? await pool.query("SELECT document_id FROM document WHERE created_by = ANY($1::bigint[])", [userIds])
      : { rows: [] };
    const documentIds = new Set(ownedDocuments.rows.map((row) => String(row.document_id)));
    if (documentId) documentIds.add(String(documentId));

    const storedKeys = userIds.length
      ? await pool.query(
        "SELECT file_attachment.storage_key FROM file_attachment JOIN document USING (document_id) WHERE document.created_by = ANY($1::bigint[])",
        [userIds]
      )
      : { rows: [] };
    for (const row of storedKeys.rows) testStorageKeys.add(row.storage_key);
    const keys = [...testStorageKeys];
    if (keys.some((key) => typeof key !== "string" || !TEST_ATTACHMENT_KEY_PATTERN.test(key))) {
      throw new Error("Refusing to clean up a non-test-shaped Storage key.");
    }
    if (keys.length) {
      const { error } = await getSupabaseStorageClient().storage.from(TEST_BUCKET).remove(keys);
      if (error) throw new Error(`Test bucket cleanup failed: ${error.message}`);
    }

    const ids = [...documentIds];
    if (ids.length) {
      await pool.query("DELETE FROM storage_cleanup_job WHERE document_id = ANY($1::bigint[])", [ids]);
      await pool.query("DELETE FROM document WHERE document_id = ANY($1::bigint[])", [ids]);
    }
    if (userIds.length) await pool.query("DELETE FROM users WHERE user_id = ANY($1::bigint[])", [userIds]);
  } finally {
    if (server) await new Promise((resolveClose, reject) => server.close((error) => error ? reject(error) : resolveClose()));
    await pool.end();
  }
});

test("session access, draft privacy, company visibility, notifications and attachment authorization", async () => {
  const health = await request("/api/health/db");
  assert.equal(health.response.status, 200);
  assert.equal(health.data.database, TEST_DATABASE);

  const teamsResponse = await request("/api/teams");
  assert.equal(teamsResponse.response.status, 200);
  const teams = teamsResponse.data.data;
  assert.ok(teams.length >= 2, "at least two teams are required");
  const owner = await createAccount(Number(teams[0].team_id), 1);
  const otherTeamUser = await createAccount(Number(teams[1].team_id), 2);
  const sameTeamUser = await createAccount(Number(teams[0].team_id), 3);
  const currentUser = await request("/api/auth/me", { cookie: owner.cookie });
  assert.equal(currentUser.response.status, 200);
  assert.equal(currentUser.data.data.user_name, owner.username);

  const typeResponse = await request(`/api/document-types?teamId=${owner.teamId}`);
  const documentTypeId = Number(typeResponse.data.data[0]?.document_type_id);
  assert.ok(documentTypeId, "the owner team needs at least one document type");
  const title = `Integration ${suffix}`;
  const draftResponse = await jsonRequest("/api/documents/drafts", {
    job_name: title,
    document_type_id: documentTypeId,
    document_number: `DOC-${suffix}`,
    work_execution: "Pengujian integrasi",
    work_unit: "WCTR",
    contract_date: "2026-01-01",
    work_date: "2026-01-02",
  }, owner.cookie);
  assert.equal(draftResponse.response.status, 201, draftResponse.data.message);
  documentId = String(draftResponse.data.data.document_id);

  const draftList = await request(`/api/documents/drafts?search=${encodeURIComponent(title)}&page=1&limit=1`, { cookie: owner.cookie });
  assert.equal(draftList.response.status, 200);
  assert.equal(draftList.data.pagination?.totalItems, 1, JSON.stringify(draftList.data));
  assert.equal(String(draftList.data.data[0].document_id), documentId);

  for (const [method, path, body] of [
    ["GET", `/api/documents/${documentId}`],
    ["PATCH", `/api/documents/${documentId}`, JSON.stringify({ job_name: "Unauthorized" })],
    ["DELETE", `/api/documents/${documentId}`],
  ]) {
    const result = await request(path, {
      method,
      cookie: otherTeamUser.cookie,
      body,
      headers: body ? { "Content-Type": "application/json" } : {},
    });
    assert.equal(result.response.status, 404);
  }

  const form = new FormData();
  form.append("attachments", new Blob(["%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF"], { type: "application/pdf" }), "integration.pdf");
  const upload = await request(`/api/documents/drafts/${documentId}/attachments`, { method: "POST", cookie: owner.cookie, body: form });
  assert.equal(upload.response.status, 201, upload.data.message);
  await rememberTestDocumentAttachmentKeys(documentId, owner.username);

  const publish = await request(`/api/documents/drafts/${documentId}/publish`, { method: "POST", cookie: owner.cookie });
  assert.equal(publish.response.status, 200, publish.data.message);
  const companyList = await request(`/api/documents/archives/company?search=${encodeURIComponent(title)}`, { cookie: otherTeamUser.cookie });
  assert.equal(companyList.response.status, 200);
  assert.ok(companyList.data.data.some((doc) => String(doc.document_id) === documentId));
  const publishedDetail = await request(`/api/documents/${documentId}`, { cookie: otherTeamUser.cookie });
  assert.equal(publishedDetail.response.status, 200);
  assert.equal(publishedDetail.data.data.attachments.length, 1);
  assert.equal((await request(`/api/documents/${documentId}`, { cookie: sameTeamUser.cookie })).response.status, 404);

  const additionalAttachment = new FormData();
  additionalAttachment.append("attachments", new Blob(["%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF"], { type: "application/pdf" }), "published-additional.pdf");
  const addToPublished = await request(`/api/documents/${documentId}/attachments`, {
    method: "POST", cookie: owner.cookie, body: additionalAttachment,
  });
  assert.equal(addToPublished.response.status, 201, addToPublished.data.message);
  await rememberTestDocumentAttachmentKeys(documentId, owner.username);
  const publishedAfterUpload = await request(`/api/documents/${documentId}`, { cookie: owner.cookie });
  assert.equal(publishedAfterUpload.response.status, 200);
  assert.equal(publishedAfterUpload.data.data.attachments.length, 2);

  const attachment = publishedDetail.data.data.attachments[0];
  const download = await request(attachment.download_url, { cookie: otherTeamUser.cookie });
  assert.equal(download.response.status, 200);
  assert.equal(download.response.redirected, false, "attachment endpoint should return JSON instead of redirecting to Storage");
  assert.equal(download.data.status, "ok");
  assert.equal(download.data.data.fileName, "integration.pdf");
  const signedDownloadUrl = new URL(download.data.data.signedUrl);
  assert.equal(signedDownloadUrl.protocol, "https:");
  assert.match(signedDownloadUrl.hostname, /\.supabase\.co$/);
  assert.equal((await request(attachment.download_url, { cookie: sameTeamUser.cookie })).response.status, 404);
  assert.equal((await request(attachment.download_url)).response.status, 401);

  const otherUpload = new FormData();
  otherUpload.append("attachments", new Blob(["%PDF-1.7\n%%EOF"], { type: "application/pdf" }), "forbidden.pdf");
  assert.equal((await request(`/api/documents/${documentId}/attachments`, { method: "POST", cookie: otherTeamUser.cookie, body: otherUpload })).response.status, 404);

  const notifications = await request("/api/notifications", { cookie: otherTeamUser.cookie });
  assert.equal(notifications.response.status, 200);
  const notification = notifications.data.data.find((item) => String(item.document_id) === documentId);
  assert.ok(notification, "publishing should create a notification for another team");
  assert.equal((await request(`/api/notifications/${notification.notification_id}/read`, { method: "PATCH", cookie: sameTeamUser.cookie })).response.status, 404);
  const read = await request(`/api/notifications/${notification.notification_id}/read`, { method: "PATCH", cookie: otherTeamUser.cookie });
  assert.equal(read.response.status, 200);
  assert.equal(read.data.data.is_read, true);

  assert.equal((await jsonRequest(`/api/documents/${documentId}`, { job_name: title }, otherTeamUser.cookie, "PATCH")).response.status, 404);
  assert.equal((await request(`/api/documents/${documentId}`, { method: "DELETE", cookie: otherTeamUser.cookie })).response.status, 404);
  assert.equal((await request(`/api/documents/${documentId}`)).response.status, 401);

  const removed = await request(`/api/documents/${documentId}`, { method: "DELETE", cookie: owner.cookie });
  assert.equal(removed.response.status, 200);
});
