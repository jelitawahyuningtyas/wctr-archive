export function createAttachmentObjectUrl(blob, urlApi = URL) {
  return urlApi.createObjectURL(blob);
}

export function revokeAttachmentObjectUrl(objectUrl, urlApi = URL) {
  if (objectUrl) urlApi.revokeObjectURL(objectUrl);
}

export function startAttachmentDownload(
  objectUrl,
  fileName,
  {
    documentRef = document,
    urlApi = URL,
    schedule = globalThis.setTimeout,
  } = {},
) {
  const link = documentRef.createElement("a");
  link.href = objectUrl;
  link.download = fileName;
  link.click();
  schedule(() => revokeAttachmentObjectUrl(objectUrl, urlApi), 1000);
}
