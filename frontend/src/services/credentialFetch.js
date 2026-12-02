export function fetchWithSession(url, options = {}, fetchImpl = fetch) {
  return fetchImpl(url, { ...options, credentials: "include" });
}

export function fetchSignedUrl(url, options = {}, fetchImpl = fetch) {
  return fetchImpl(url, { ...options, credentials: "omit" });
}

export async function fetchAttachmentBlob(url, parseResponse, fetchImpl = fetch) {
  const authorizationResponse = await fetchWithSession(
    url,
    { method: "GET" },
    fetchImpl,
  );
  const authorization = await parseResponse(authorizationResponse);
  const signedUrl = authorization?.data?.signedUrl;
  if (typeof signedUrl !== "string" || !signedUrl) {
    throw new Error("Backend tidak mengembalikan signed URL lampiran.");
  }

  const fileResponse = await fetchSignedUrl(signedUrl, {}, fetchImpl);
  return parseResponse(fileResponse);
}
