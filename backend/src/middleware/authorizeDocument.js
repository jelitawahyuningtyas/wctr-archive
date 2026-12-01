import { findDraftForAttachment, findOwnedDocumentForAttachment } from "../repositories/documentRepository.js";
import { parseDocumentId } from "../validators/documentValidator.js";

export async function authorizeDraftAttachment(request, response, next) {
  const documentId = parseDocumentId(request.params.documentId);
  if (documentId === null) {
    return response.status(400).json({ status: "error", message: "ID dokumen tidak valid." });
  }

  try {
    const draft = await findDraftForAttachment(documentId, request.user.user_id);
    if (!draft) {
      return response.status(404).json({ status: "error", message: "Draft tidak ditemukan." });
    }
    request.documentId = documentId;
    return next();
  } catch (error) {
    console.error("Draft authorization error:", error);
    return response.status(500).json({ status: "error", message: "Draft gagal diperiksa." });
  }
}

export async function authorizeOwnedAttachment(request, response, next) {
  const documentId = parseDocumentId(request.params.documentId);
  if (documentId === null) {
    return response.status(400).json({ status: "error", message: "ID dokumen tidak valid." });
  }
  try {
    const document = await findOwnedDocumentForAttachment(documentId, request.user.user_id);
    if (!document) {
      return response.status(404).json({ status: "error", message: "Dokumen milik akun ini tidak ditemukan." });
    }
    request.documentId = documentId;
    return next();
  } catch (error) {
    console.error("Attachment authorization error:", error);
    return response.status(500).json({ status: "error", message: "Dokumen gagal diperiksa." });
  }
}
