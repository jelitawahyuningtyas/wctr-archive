import { fetchAttachmentBlob, fetchWithSession } from "./credentialFetch";
import { createAttachmentObjectUrl } from "./attachmentObjectUrl";

const configuredApiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
if (import.meta.env.PROD && !configuredApiBaseUrl) {
  throw new Error("VITE_API_BASE_URL wajib disetel untuk production build.");
}
if (import.meta.env.PROD && /localhost|127\.0\.0\.1/i.test(configuredApiBaseUrl)) {
  throw new Error("VITE_API_BASE_URL production tidak boleh menunjuk ke localhost.");
}
if (import.meta.env.PROD && !/^https:\/\//i.test(configuredApiBaseUrl)) {
  throw new Error("VITE_API_BASE_URL production harus menggunakan HTTPS.");
}
const API_BASE_URL = (configuredApiBaseUrl || "http://localhost:3000").replace(/\/$/, "");

export function apiUrl(path) {
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

export async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const hasBody = options.body !== undefined && options.body !== null;
  if (hasBody && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetchWithSession(apiUrl(path), {
    ...options,
    headers,
  });
  return parseResponse(response);
}

async function parseResponse(response) {
  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json")
    ? await response.json()
    : await response.blob();

  if (!response.ok || (payload && payload.status === "error")) {
    const error = new Error(payload?.message || `Request gagal (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return payload;
}

export async function fetchSignedAttachment(url) {
  return fetchAttachmentBlob(apiUrl(url), parseResponse);
}

export function normalizeUser(user) {
  if (!user) return null;
  return {
    id: String(user.user_id),
    name: user.user_name,
    email: user.email,
    teamId: Number(user.team_id),
    team: user.team_name,
  };
}

export function normalizeDocument(document) {
  const attachments = (document.attachments || []).map((attachment) => ({
    ...attachment,
    id: attachment.file_attachment_id,
    name: attachment.file_name,
    type: attachment.mime_type,
    mimeType: attachment.mime_type,
    downloadUrl: attachment.download_url ? apiUrl(attachment.download_url) : "",
  }));

  return {
    ...document,
    id: String(document.document_id),
    title: document.job_name || "Tanpa Judul",
    jobName: document.job_name || "",
    documentTypeId: document.document_type_id ?? "",
    documentType: document.document_type_name || "",
    documentNumber: document.document_number || "",
    workExecution: document.work_execution || "",
    workUnit: document.work_unit || "",
    contractDate: document.contract_date?.slice?.(0, 10) || document.contract_date || "",
    workDate: document.work_date?.slice?.(0, 10) || document.work_date || "",
    valueBeforePpn: document.value_before_tax ?? "",
    valueAfterPpn: document.value_after_tax ?? "",
    createdBy: String(document.created_by ?? ""),
    uploader: {
      id: String(document.created_by ?? ""),
      name: document.uploader_user_name || "",
      team: document.uploader_team_name || "",
    },
    attachments,
  };
}

export function documentPayload(formData) {
  return {
    job_name: formData.jobName || null,
    document_type_id: formData.documentType ? Number(formData.documentType) : null,
    document_number: formData.documentNumber || null,
    work_execution: formData.workExecution || null,
    work_unit: formData.workUnit || null,
    contract_date: formData.contractDate || null,
    work_date: formData.workDate || null,
    value_before_tax: formData.valueBeforePpn || null,
    value_after_tax: formData.valueAfterPpn || null,
  };
}

export async function fetchDocumentTypes(teamId) {
  const result = await apiRequest(`/api/document-types?teamId=${teamId}`);
  return result.data;
}

export async function fetchDashboard() {
  const result = await apiRequest("/api/dashboard");
  return result.data;
}

export async function fetchDocumentList(kind, params = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== "" && value !== null && value !== undefined) query.set(key, value);
  }
  const suffix = query.size ? `?${query}` : "";
  const result = await apiRequest(`/api/documents/archives/${kind}${suffix}`);
  return { ...result, data: result.data.map(normalizeDocument) };
}

export async function fetchDraftList(params = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== "" && value !== null && value !== undefined) query.set(key, value);
  }
  const suffix = query.size ? `?${query}` : "";
  const result = await apiRequest(`/api/documents/drafts${suffix}`);
  return { ...result, data: result.data.map(normalizeDocument) };
}

export async function fetchDocument(documentId) {
  const result = await apiRequest(`/api/documents/${documentId}`);
  return normalizeDocument(result.data);
}

export async function fetchDraft(documentId) {
  const result = await apiRequest(`/api/documents/drafts/${documentId}`);
  return normalizeDocument(result.data);
}

export async function uploadAttachments(documentId, files, { isDraft = true } = {}) {
  if (!files?.length) return [];
  const baseRoute = isDraft
    ? `/api/documents/drafts/${documentId}/attachments`
    : `/api/documents/${documentId}/attachments`;
  const initiated = await apiRequest(`${baseRoute}/upload-urls`, {
    method: "POST",
    body: JSON.stringify({
      files: files.map((file) => ({ fileName: file.name, fileSize: file.size })),
    }),
  });

  let directUploadError;
  try {
    for (const [index, intent] of initiated.data.entries()) {
      const uploadResponse = await fetch(intent.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": intent.mimeType },
        body: files[index],
      });
      if (!uploadResponse.ok) {
        throw new Error(`Upload ${intent.fileName} gagal (${uploadResponse.status}).`);
      }
    }
  } catch (error) {
    directUploadError = error;
  }

  try {
    const finalized = await apiRequest(`${baseRoute}/finalize`, {
      method: "POST",
      body: JSON.stringify({ tickets: initiated.data.map(({ ticket }) => ticket) }),
    });
    return finalized.data;
  } catch (error) {
    throw directUploadError || error;
  }
}

export async function fetchNotifications() {
  const result = await apiRequest("/api/notifications");
  return result.data.map((item) => ({
    id: String(item.notification_id),
    documentId: String(item.document_id),
    isRead: item.is_read,
    createdAt: item.created_at,
    documentTitle: item.document_title || "Tanpa Judul",
    uploaderName: item.uploader_user_name,
    uploaderTeam: item.uploader_team_name,
  }));
}

export async function markNotificationRead(notificationId) {
  return apiRequest(`/api/notifications/${notificationId}/read`, { method: "PATCH" });
}

export async function downloadAttachment(attachment) {
  const blob = await fetchSignedAttachment(attachment.downloadUrl);
  return createAttachmentObjectUrl(blob);
}
