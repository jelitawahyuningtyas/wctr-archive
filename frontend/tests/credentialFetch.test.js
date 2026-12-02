import assert from "node:assert/strict";
import test from "node:test";
import { fetchSignedUrl, fetchWithSession } from "../src/services/credentialFetch.js";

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
