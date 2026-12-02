import assert from "node:assert/strict";
import test from "node:test";
import { fetchAttachmentBlob, fetchSignedUrl, fetchWithSession } from "../src/services/credentialFetch.js";
import { createAttachmentObjectUrl, revokeAttachmentObjectUrl, startAttachmentDownload } from "../src/services/attachmentObjectUrl.js";

test("backend API requests include the session cookie", async () => {
  let requestOptions;
  const fetchImpl = async (_url, options) => {
    requestOptions = options;
    return new Response("ok");
  };

  await fetchWithSession("https://api.example.test/api/documents", {}, fetchImpl);

  assert.equal(requestOptions.credentials, "include");
});

test("Supabase signed URL requests omit session credentials", async () => {
  let requestOptions;
  const fetchImpl = async (_url, options) => {
    requestOptions = options;
    return new Response("file content");
  };

  await fetchSignedUrl("https://storage.example.test/signed/file", {}, fetchImpl);

  assert.equal(requestOptions.credentials, "omit");
});

test("attachment transfer authenticates with backend, then fetches the signed URL without credentials", async () => {
  const requests = [];
  const backendResponse = Response.json({
    status: "ok",
    data: { signedUrl: "https://project.supabase.co/storage/v1/object/sign/private/report.pdf?token=test" },
  });
  const fileResponse = new Response(new Blob(["%PDF-1.7"], { type: "application/pdf" }), {
    headers: { "Content-Type": "application/pdf" },
  });
  const fetchImpl = async (url, options) => {
    requests.push({ url, options });
    return requests.length === 1 ? backendResponse : fileResponse;
  };
  const parseResponse = async (response) => {
    if (!response.ok) throw new Error(`Request failed (${response.status})`);
    return response.headers.get("content-type")?.includes("application/json")
      ? response.json()
      : response.blob();
  };

  const blob = await fetchAttachmentBlob(
    "https://backend.example.test/api/documents/10/attachments/9",
    parseResponse,
    fetchImpl,
  );

  assert.equal(requests.length, 2);
  assert.equal(requests[0].options.credentials, "include");
  assert.equal(requests[0].options.method, "GET");
  assert.equal(requests[1].url, "https://project.supabase.co/storage/v1/object/sign/private/report.pdf?token=test");
  assert.equal(requests[1].options.credentials, "omit");
  assert.equal(blob.type, "application/pdf");
});

test("attachment transfer rejects a backend redirect response without signed URL JSON", async () => {
  const fetchImpl = async (_url, options) => {
    assert.equal(options.credentials, "include");
    return new Response(null, { status: 302, headers: { Location: "https://project.supabase.co/file" } });
  };

  await assert.rejects(
    fetchAttachmentBlob("https://backend.example.test/api/documents/10/attachments/9", async (response) => {
      assert.equal(response.status, 302);
      return {};
    }, fetchImpl),
    /Backend tidak mengembalikan signed URL lampiran/,
  );
});

test("preview object URL is created from the Blob and revoked during cleanup", () => {
  const calls = [];
  const urlApi = {
    createObjectURL: (blob) => {
      calls.push(["create", blob]);
      return "blob:preview-pdf";
    },
    revokeObjectURL: (url) => calls.push(["revoke", url]),
  };
  const blob = new Blob(["%PDF-1.7"], { type: "application/pdf" });
  const objectUrl = createAttachmentObjectUrl(blob, urlApi);

  assert.equal(objectUrl, "blob:preview-pdf");
  revokeAttachmentObjectUrl(objectUrl, urlApi);
  assert.deepEqual(calls, [["create", blob], ["revoke", "blob:preview-pdf"]]);
});

test("download uses the original filename and revokes its object URL after click", () => {
  const calls = [];
  const urlApi = { revokeObjectURL: (url) => calls.push(["revoke", url]) };
  const link = {
    click: () => calls.push(["click", link.href, link.download]),
  };
  let revokeLater;
  startAttachmentDownload("blob:download-pdf", "original-name.pdf", {
    documentRef: { createElement: (tag) => {
      assert.equal(tag, "a");
      return link;
    } },
    urlApi,
    schedule: (callback, delay) => {
      revokeLater = callback;
      calls.push(["schedule", delay]);
    },
  });

  assert.deepEqual(calls, [["click", "blob:download-pdf", "original-name.pdf"], ["schedule", 1000]]);
  revokeLater();
  assert.deepEqual(calls.at(-1), ["revoke", "blob:download-pdf"]);
});
