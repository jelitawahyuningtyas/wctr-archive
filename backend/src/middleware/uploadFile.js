import multer from "multer";

export const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024;
export const MAX_ATTACHMENTS_PER_REQUEST = 5;

const parseMultipartFiles = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_ATTACHMENT_SIZE_BYTES,
    files: MAX_ATTACHMENTS_PER_REQUEST,
    fields: 0,
  },
}).array("attachments", MAX_ATTACHMENTS_PER_REQUEST);

export function uploadAttachments(request, response, next) {
  parseMultipartFiles(request, response, (error) => {
    if (!error) {
      if (!Array.isArray(request.files) || request.files.length === 0) {
        return response.status(400).json({
          status: "error",
          message: "Pilih setidaknya satu file pada field attachments (form-data, tipe File).",
        });
      }
      return next();
    }

    if (error instanceof multer.MulterError) {
      const tooManyFiles =
        error.code === "LIMIT_FILE_COUNT" ||
        (error.code === "LIMIT_UNEXPECTED_FILE" && error.field === "attachments");
      const statusCode =
        error.code === "LIMIT_FILE_SIZE" || tooManyFiles
          ? 413
          : 400;
      const message = error.code === "LIMIT_FILE_SIZE"
        ? "Ukuran setiap lampiran maksimal 10 MB."
        : tooManyFiles
          ? "Maksimal 5 lampiran dapat diunggah dalam satu request."
          : "Format request upload tidak sesuai.";
      return response.status(statusCode).json({ status: "error", message });
    }

    console.error("Multipart upload error:", error);
    return response.status(400).json({ status: "error", message: "Request upload tidak valid." });
  });
}
