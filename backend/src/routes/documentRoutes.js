import { Router } from "express";
import {
  createDraft,
  getDraftById,
  getDrafts,
  getCompanyArchives,
  getDocumentById,
  downloadAttachment,
  getMyArchives,
  publishDraft,
  uploadDocumentAttachments,
  createAttachmentUploadUrls,
  finalizeAttachmentUpload,
  updateDocument,
  deleteDocument,
} from "../controllers/documentController.js";
import { authorizeDraftAttachment, authorizeOwnedAttachment } from "../middleware/authorizeDocument.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { validateCreateDraft } from "../middleware/validateCreateDraft.js";
import { uploadAttachments } from "../middleware/uploadFile.js";
import { validateArchiveListQuery } from "../middleware/validateArchiveListQuery.js";
import { validateUpdateDocument } from "../middleware/validateUpdateDocument.js";

const router = Router();

// Semua route dokumen wajib memakai session login.
router.use(requireAuth);

router.get("/archives/mine", validateArchiveListQuery(), getMyArchives);
router.get(
  "/archives/company",
  validateArchiveListQuery({ allowTeamFilter: true }),
  getCompanyArchives
);
router.post("/drafts", validateCreateDraft, createDraft);
router.get("/drafts", validateArchiveListQuery(), getDrafts);
router.get("/drafts/:documentId", getDraftById);
router.post("/drafts/:documentId/publish", publishDraft);
router.post(
  "/drafts/:documentId/attachments/upload-urls",
  authorizeDraftAttachment,
  createAttachmentUploadUrls
);
router.post(
  "/drafts/:documentId/attachments/finalize",
  authorizeDraftAttachment,
  finalizeAttachmentUpload
);
router.post(
  "/drafts/:documentId/attachments",
  authorizeDraftAttachment,
  uploadAttachments,
  uploadDocumentAttachments
);
router.post(
  "/:documentId/attachments/upload-urls",
  authorizeOwnedAttachment,
  createAttachmentUploadUrls
);
router.post(
  "/:documentId/attachments/finalize",
  authorizeOwnedAttachment,
  finalizeAttachmentUpload
);
router.post(
  "/:documentId/attachments",
  authorizeOwnedAttachment,
  uploadAttachments,
  uploadDocumentAttachments
);
router.get(
  "/:documentId/attachments/:attachmentId",
  downloadAttachment
);
router.get("/:documentId", getDocumentById);
router.patch("/:documentId", validateUpdateDocument, updateDocument);
router.delete("/:documentId", deleteDocument);

export default router;
