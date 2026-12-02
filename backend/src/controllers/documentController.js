import {
  getDraftForUser,
  getDraftsForUser,
  getCompanyPublishedArchives,
  getMyPublishedArchives,
  getDocumentDetailsForUser,
  getAttachmentDownloadForUser,
  deleteDocumentForUser,
  publishDraftForUser,
  saveDraft,
  updateDocumentForUser,
} from "../services/documentService.js";
import { createAttachmentUploadIntents, finalizeAttachmentUploads, storeAttachments } from "../services/fileService.js";
import { parseDocumentId } from "../validators/documentValidator.js";

export async function createDraft(request, response) {
  try {
    const draft = await saveDraft({ user: request.user, document: request.draftInput });
    return response.status(201).json({
      status: "ok",
      message: "Draft berhasil disimpan.",
      data: draft,
    });
  } catch (error) {
    if (error.statusCode) {
      return response.status(error.statusCode).json({ status: "error", message: error.message });
    }
    console.error("Create draft error:", error);
    return response.status(500).json({ status: "error", message: "Draft gagal disimpan." });
  }
}

export async function getDrafts(request, response) {
  try {
    const result = await getDraftsForUser(request.user.user_id, request.archiveListQuery);
    return response.status(200).json({ status: "ok", data: result.items, pagination: result.pagination });
  } catch (error) {
    console.error("Fetch drafts error:", error);
    return response.status(500).json({ status: "error", message: "Daftar draft gagal diambil." });
  }
}

export async function getDraftById(request, response) {
  const documentId = parseDocumentId(request.params.documentId);
  if (documentId === null) {
    return response.status(400).json({ status: "error", message: "ID dokumen tidak valid." });
  }

  try {
    const draft = await getDraftForUser(documentId, request.user.user_id);
    if (!draft) {
      return response.status(404).json({ status: "error", message: "Draft tidak ditemukan." });
    }
    return response.status(200).json({ status: "ok", data: draft });
  } catch (error) {
    console.error("Fetch draft error:", error);
    return response.status(500).json({ status: "error", message: "Draft gagal diambil." });
  }
}

export async function uploadDocumentAttachments(request, response) {
  try {
    const attachments = await storeAttachments(request.documentId, request.files);
    return response.status(201).json({
      status: "ok",
      message: "Lampiran berhasil diunggah.",
      data: attachments,
    });
  } catch (error) {
    if (error.statusCode) {
      return response.status(error.statusCode).json({ status: "error", message: error.message });
    }
    console.error("Upload attachment error:", error);
    return response.status(500).json({ status: "error", message: "Lampiran gagal disimpan." });
  }
}

export async function createAttachmentUploadUrls(request, response) {
  try {
    const intents = await createAttachmentUploadIntents(
      request.documentId,
      request.user.user_id,
      request.body?.files
    );
    return response.status(201).json({ status: "ok", data: intents });
  } catch (error) {
    if (error.statusCode) {
      return response.status(error.statusCode).json({ status: "error", message: error.message });
    }
    console.error("Create attachment upload URL error:", error);
    return response.status(502).json({ status: "error", message: "URL upload lampiran gagal disiapkan." });
  }
}

export async function finalizeAttachmentUpload(request, response) {
  try {
    const attachments = await finalizeAttachmentUploads(
      request.documentId,
      request.user.user_id,
      request.body?.tickets
    );
    return response.status(201).json({ status: "ok", message: "Lampiran berhasil disimpan.", data: attachments });
  } catch (error) {
    if (error.statusCode) {
      return response.status(error.statusCode).json({ status: "error", message: error.message });
    }
    console.error("Finalize attachment upload error:", error);
    return response.status(500).json({ status: "error", message: "Lampiran gagal divalidasi atau disimpan." });
  }
}

export async function publishDraft(request, response) {
  const documentId = parseDocumentId(request.params.documentId);
  if (documentId === null) {
    return response.status(400).json({ status: "error", message: "ID dokumen tidak valid." });
  }

  try {
    const document = await publishDraftForUser(documentId, request.user);
    return response.status(200).json({
      status: "ok",
      message: "Arsip berhasil dipublikasikan.",
      data: document,
    });
  } catch (error) {
    if (error.statusCode) {
      return response.status(error.statusCode).json({ status: "error", message: error.message });
    }
    console.error("Publish archive error:", error);
    return response.status(500).json({ status: "error", message: "Arsip gagal dipublikasikan." });
  }
}

async function sendArchiveList(request, response, getArchives, errorLabel) {
  try {
    const result = await getArchives(request.user, request.archiveListQuery);
    return response.status(200).json({
      status: "ok",
      data: result.items,
      pagination: result.pagination,
    });
  } catch (error) {
    console.error(`${errorLabel} error:`, error);
    return response.status(500).json({
      status: "error",
      message: `${errorLabel} gagal diambil.`,
    });
  }
}

export function getMyArchives(request, response) {
  return sendArchiveList(request, response, getMyPublishedArchives, "Daftar Arsip Saya");
}

export function getCompanyArchives(request, response) {
  return sendArchiveList(request, response, getCompanyPublishedArchives, "Daftar Arsip Perusahaan");
}

export async function getDocumentById(request, response) {
  const documentId = parseDocumentId(request.params.documentId);
  if (documentId === null) {
    return response.status(400).json({ status: "error", message: "ID dokumen tidak valid." });
  }

  try {
    const document = await getDocumentDetailsForUser(documentId, request.user);
    return response.status(200).json({ status: "ok", data: document });
  } catch (error) {
    if (error.statusCode) {
      return response.status(error.statusCode).json({ status: "error", message: error.message });
    }
    console.error("Fetch document detail error:", error);
    return response.status(500).json({ status: "error", message: "Detail dokumen gagal diambil." });
  }
}

export async function updateDocument(request, response) {
  const documentId = parseDocumentId(request.params.documentId);
  if (documentId === null) {
    return response.status(400).json({ status: "error", message: "ID dokumen tidak valid." });
  }

  try {
    const document = await updateDocumentForUser(
      documentId,
      request.user,
      request.documentChanges
    );
    return response.status(200).json({
      status: "ok",
      message: "Dokumen berhasil diperbarui.",
      data: document,
    });
  } catch (error) {
    if (error.statusCode) {
      return response.status(error.statusCode).json({ status: "error", message: error.message });
    }
    console.error("Update document error:", error);
    return response.status(500).json({ status: "error", message: "Dokumen gagal diperbarui." });
  }
}

export async function deleteDocument(request, response) {
  const documentId = parseDocumentId(request.params.documentId);
  if (documentId === null) {
    return response.status(400).json({ status: "error", message: "ID dokumen tidak valid." });
  }

  try {
    const deletedDocument = await deleteDocumentForUser(documentId, request.user.user_id);
    return response.status(200).json({
      status: "ok",
      message: "Dokumen berhasil dihapus.",
      data: deletedDocument,
    });
  } catch (error) {
    if (error.statusCode) {
      return response.status(error.statusCode).json({ status: "error", message: error.message });
    }
    console.error("Delete document error:", error);
    return response.status(500).json({ status: "error", message: "Dokumen gagal dihapus." });
  }
}

export async function downloadAttachment(request, response) {
  const documentId = parseDocumentId(request.params.documentId);
  const attachmentId = parseDocumentId(request.params.attachmentId);
  if (documentId === null || attachmentId === null) {
    return response.status(400).json({ status: "error", message: "ID dokumen atau lampiran tidak valid." });
  }

  try {
    const { attachment, signedUrl } = await getAttachmentDownloadForUser(
      documentId,
      attachmentId,
      request.user
    );
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("Referrer-Policy", "no-referrer");
    return response.status(200).json({
      status: "ok",
      data: {
        signedUrl,
        fileName: attachment.file_name,
        mimeType: attachment.mime_type,
      },
    });
  } catch (error) {
    if (error.statusCode) {
      return response.status(error.statusCode).json({ status: "error", message: error.message });
    }
    console.error("Prepare attachment download error:", error);
    return response.status(500).json({ status: "error", message: "Lampiran gagal diambil." });
  }
}
