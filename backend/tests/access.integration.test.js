import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";
import pool from "../src/config/database.js";
import { deleteStoredAttachments } from "../src/services/fileService.js";

const API = process.env.TEST_API_BASE_URL || "http://localhost:3000";
const password = "Integration-Test-Password-2026!";
const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
const testUsers = [];
const testSessions = [];
let ownerSession = "";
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

after(async () => {
  try {
    await Promise.all(testSessions.map((cookie) => request("/api/auth/logout", { method: "POST", cookie }).catch(() => {})));
    if (testUsers.length) {
      const users = await pool.query("SELECT user_id FROM users WHERE user_name = ANY($1::text[])", [testUsers]);
      const ids = users.rows.map((row) => row.user_id);
      if (ids.length) {
        const files = await pool.query(
          "SELECT storage_key FROM file_attachment WHERE document_id IN (SELECT document_id FROM document WHERE created_by = ANY($1::bigint[]))",
          [ids]
        );
        await pool.query("DELETE FROM document WHERE created_by = ANY($1::bigint[])", [ids]);
        await deleteStoredAttachments(files.rows.map((row) => row.storage_key));
        await pool.query("DELETE FROM users WHERE user_id = ANY($1::bigint[])", [ids]);
      }
    }
  } finally {
    await pool.end();
  }
});

test("session access, draft privacy, company visibility, notifications and published attachment edits", async () => {
  const health = await request("/api/health/db");
  assert.equal(health.response.status, 200, "backend and database must be running");

  const teamsResponse = await request("/api/teams");
  assert.equal(teamsResponse.response.status, 200);
  const teams = teamsResponse.data.data;
  assert.ok(teams.length >= 2, "at least two teams are required");
  const owner = await createAccount(Number(teams[0].team_id), 1);
  ownerSession = owner.cookie;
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

  const privateDetail = await request(`/api/documents/${documentId}`, { cookie: otherTeamUser.cookie });
  assert.equal(privateDetail.response.status, 404);
  const privateEdit = await jsonRequest(`/api/documents/${documentId}`, { job_name: "Unauthorized" }, otherTeamUser.cookie, "PATCH");
  assert.equal(privateEdit.response.status, 404);
  const privateDelete = await request(`/api/documents/${documentId}`, { method: "DELETE", cookie: otherTeamUser.cookie });
  assert.equal(privateDelete.response.status, 404);

  const form = new FormData();
  form.append("attachments", new Blob(["%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF"], { type: "application/pdf" }), "integration.pdf");
  const upload = await request(`/api/documents/drafts/${documentId}/attachments`, { method: "POST", cookie: owner.cookie, body: form });
  assert.equal(upload.response.status, 201, upload.data.message);
  const publish = await request(`/api/documents/drafts/${documentId}/publish`, { method: "POST", cookie: owner.cookie });
  assert.equal(publish.response.status, 200, publish.data.message);

  const companyList = await request(`/api/documents/archives/company?search=${encodeURIComponent(title)}`, { cookie: otherTeamUser.cookie });
  assert.equal(companyList.response.status, 200);
  assert.ok(companyList.data.data.some((doc) => String(doc.document_id) === documentId));
  const publishedDetail = await request(`/api/documents/${documentId}`, { cookie: otherTeamUser.cookie });
  assert.equal(publishedDetail.response.status, 200);
  assert.equal(publishedDetail.data.data.attachments.length, 1);
  const privateSameTeam = await request(`/api/documents/${documentId}`, { cookie: sameTeamUser.cookie });
  assert.equal(privateSameTeam.response.status, 404);

  const newAttachment = new FormData();
  newAttachment.append("attachments", new Blob(["%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF"], { type: "application/pdf" }), "additional.pdf");
  const addToPublished = await request(`/api/documents/${documentId}/attachments`, { method: "POST", cookie: owner.cookie, body: newAttachment });
  assert.equal(addToPublished.response.status, 201, addToPublished.data.message);
  const publishedAfterUpload = await request(`/api/documents/${documentId}`, { cookie: owner.cookie });
  assert.equal(publishedAfterUpload.response.status, 200);
  assert.equal(publishedAfterUpload.data.data.attachments.length, 2);
  const download = await request(publishedAfterUpload.data.data.attachments[0].download_url, { cookie: otherTeamUser.cookie });
  assert.equal(download.response.status, 200);
  assert.match(Buffer.from(download.data).toString("ascii", 0, 8), /^%PDF-1\./);
  const otherUpload = new FormData();
  otherUpload.append("attachments", new Blob(["%PDF-1.7\n%%EOF"], { type: "application/pdf" }), "forbidden.pdf");
  const denyOtherUpload = await request(`/api/documents/${documentId}/attachments`, { method: "POST", cookie: otherTeamUser.cookie, body: otherUpload });
  assert.equal(denyOtherUpload.response.status, 404);

  const notifications = await request("/api/notifications", { cookie: otherTeamUser.cookie });
  assert.equal(notifications.response.status, 200);
  const notification = notifications.data.data.find((item) => String(item.document_id) === documentId);
  assert.ok(notification, "publishing should create a notification for another team");
  const wrongReader = await request(`/api/notifications/${notification.notification_id}/read`, { method: "PATCH", cookie: sameTeamUser.cookie });
  assert.equal(wrongReader.response.status, 404);
  const read = await request(`/api/notifications/${notification.notification_id}/read`, { method: "PATCH", cookie: otherTeamUser.cookie });
  assert.equal(read.response.status, 200);
  assert.equal(read.data.data.is_read, true);

  const publishedEdit = await jsonRequest(`/api/documents/${documentId}`, { job_name: title }, otherTeamUser.cookie, "PATCH");
  assert.equal(publishedEdit.response.status, 404);
  const publishedDelete = await request(`/api/documents/${documentId}`, { method: "DELETE", cookie: otherTeamUser.cookie });
  assert.equal(publishedDelete.response.status, 404);
  const noSession = await request(`/api/documents/${documentId}`);
  assert.equal(noSession.response.status, 401);

  const removed = await request(`/api/documents/${documentId}`, { method: "DELETE", cookie: owner.cookie });
  assert.equal(removed.response.status, 200);
  documentId = "";
});
