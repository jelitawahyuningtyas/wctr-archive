import {
  createDraft as insertDraft,
  deleteDocumentByOwner,
  findAttachmentsByDocumentId,
  findDraftByIdAndOwner,
  findDraftsByOwner,
  findDocumentByIdAndOwner,
  findDocumentForViewer,
  countAttachmentsForDocument,
  findCompanyPublishedArchives,
  findMyPublishedArchives,
  isDocumentTypeAvailableForTeam,
  publishDraftByOwner,
  updateDocumentByOwner,
} from "../repositories/documentRepository.js";
import {
  deleteStoredAttachments,
  getStoredAttachmentForDownload,
} from "./fileService.js";

function createDocumentError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

export async function saveDraft({ user, document }) {
  if (
    document.document_type_id !== null &&
    !(await isDocumentTypeAvailableForTeam(document.document_type_id, user.team_id))
  ) {
    throw createDocumentError("Jenis dokumen tidak tersedia untuk tim akun ini.", 400);
  }

  // Pemilik berasal dari session login, sedangkan status ditetapkan query sebagai DRAFT.
  return insertDraft({ createdBy: user.user_id, document });
}

export function getDraftsForUser(userId, filters) {
  return findDraftsByOwner({ userId, ...filters });
}

async function addDownloadUrls(document) {
  const attachments = await findAttachmentsByDocumentId(document.document_id);
  return {
    ...document,
    attachments: attachments.map((attachment) => ({
      ...attachment,
      download_url: `/api/documents/${document.document_id}/attachments/${attachment.file_attachment_id}`,
    })),
  };
}

export async function getDraftForUser(documentId, userId) {
  const draft = await findDraftByIdAndOwner(documentId, userId);
  return draft ? addDownloadUrls(draft) : null;
}

const PUBLISH_REQUIRED_FIELDS = [
  ["job_name", "Nama pekerjaan"],
  ["document_type_id", "Jenis dokumen"],
  ["document_number", "Nomor dokumen"],
  ["work_execution", "Pelaksanaan pekerjaan"],
  ["work_unit", "Unit pekerjaan"],
  ["contract_date", "Tanggal kontrak"],
  ["work_date", "Tanggal pekerjaan"],
];

export async function publishDraftForUser(documentId, user) {
  const draft = await findDraftByIdAndOwner(documentId, user.user_id);
  if (!draft) {
    throw createDocumentError("Draft tidak ditemukan.", 404);
  }

  const missingFields = PUBLISH_REQUIRED_FIELDS
    .filter(([field]) => draft[field] === null || draft[field] === undefined ||
      (typeof draft[field] === "string" && draft[field].trim() === ""))
    .map(([, label]) => label);

  const attachmentCount = await countAttachmentsForDocument(documentId);
  if (attachmentCount === 0) missingFields.push("Lampiran");

  if (missingFields.length > 0) {
    throw createDocumentError(
      `Arsip belum bisa dipublikasikan. Lengkapi: ${missingFields.join(", ")}.`,
      400
    );
  }

  if (!(await isDocumentTypeAvailableForTeam(draft.document_type_id, user.team_id))) {
    throw createDocumentError("Jenis dokumen tidak tersedia untuk tim akun ini.", 400);
  }

  const publishedDocument = await publishDraftByOwner(documentId, user.user_id);
  if (!publishedDocument) {
    // Kondisi dapat berubah sejak draft diperiksa; jangan mengembalikan data bila bukan draft lagi.
    throw createDocumentError("Draft tidak dapat dipublikasikan. Muat ulang lalu coba lagi.", 409);
  }

  return publishedDocument;
}

export function getMyPublishedArchives(user, filters) {
  return findMyPublishedArchives({ userId: user.user_id, ...filters });
}

export function getCompanyPublishedArchives(user, filters) {
  return findCompanyPublishedArchives({
    userId: user.user_id,
    excludedTeamId: user.team_id,
    ...filters,
  });
}

export async function getDocumentDetailsForUser(documentId, user) {
  const document = await findDocumentForViewer(documentId, user.user_id, user.team_id);
  if (!document) {
    throw createDocumentError("Dokumen tidak ditemukan.", 404);
  }
  return addDownloadUrls(document);
}

const PUBLISHED_REQUIRED_FIELDS = [
  ["job_name", "Nama pekerjaan"],
  ["document_type_id", "Jenis dokumen"],
  ["document_number", "Nomor dokumen"],
  ["work_execution", "Pelaksanaan pekerjaan"],
  ["work_unit", "Unit pekerjaan"],
  ["contract_date", "Tanggal kontrak"],
  ["work_date", "Tanggal pekerjaan"],
];

function findMissingPublishedFields(document) {
  return PUBLISHED_REQUIRED_FIELDS
    .filter(([field]) => document[field] === null || document[field] === undefined ||
      (typeof document[field] === "string" && document[field].trim() === ""))
    .map(([, label]) => label);
}

export async function updateDocumentForUser(documentId, user, changes) {
  const currentDocument = await findDocumentByIdAndOwner(documentId, user.user_id);
  if (!currentDocument) {
    throw createDocumentError("Dokumen tidak ditemukan.", 404);
  }

  const updatedDocument = { ...currentDocument, ...changes };
  if (
    updatedDocument.document_type_id !== null &&
    !(await isDocumentTypeAvailableForTeam(updatedDocument.document_type_id, user.team_id))
  ) {
    throw createDocumentError("Jenis dokumen tidak tersedia untuk tim akun ini.", 400);
  }

  if (currentDocument.status === "PUBLISHED") {
    const missingFields = findMissingPublishedFields(updatedDocument);
    if (await countAttachmentsForDocument(documentId) === 0) {
      missingFields.push("Lampiran");
    }
    if (missingFields.length > 0) {
      throw createDocumentError(
        `Arsip terpublikasi harus tetap lengkap. Lengkapi: ${missingFields.join(", ")}.`,
        400
      );
    }
  }

  const savedDocument = await updateDocumentByOwner(documentId, user.user_id, updatedDocument);
  if (!savedDocument) {
    throw createDocumentError("Dokumen tidak ditemukan.", 404);
  }
  return savedDocument;
}

export async function deleteDocumentForUser(documentId, userId) {
  const deletedDocument = await deleteDocumentByOwner(documentId, userId);
  if (!deletedDocument) {
    throw createDocumentError("Dokumen tidak ditemukan.", 404);
  }

  const cleanupErrors = await deleteStoredAttachments(deletedDocument.storageKeys);
  if (cleanupErrors.length > 0) {
    console.error("Some attachment files could not be removed:", cleanupErrors.length);
  }

  return { document_id: deletedDocument.documentId };
}

export async function getAttachmentDownloadForUser(documentId, attachmentId, user) {
  const document = await findDocumentForViewer(documentId, user.user_id, user.team_id);
  if (!document) {
    throw createDocumentError("Dokumen tidak ditemukan.", 404);
  }

  const result = await getStoredAttachmentForDownload(documentId, attachmentId);
  if (!result) {
    throw createDocumentError("Lampiran tidak ditemukan.", 404);
  }
  return result;
}
