export function fetchWithSession(url, options = {}, fetchImpl = fetch) {
  return fetchImpl(url, { ...options, credentials: "include" });
}

export function fetchSignedUrl(url, options = {}, fetchImpl = fetch) {
  return fetchImpl(url, { ...options, credentials: "omit" });
}
