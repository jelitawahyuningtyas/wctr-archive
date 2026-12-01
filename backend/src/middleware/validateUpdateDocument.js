import { validateUpdateDocumentInput } from "../validators/documentValidator.js";

export function validateUpdateDocument(request, response, next) {
  const result = validateUpdateDocumentInput(request.body);
  if (!result.isValid) {
    return response.status(400).json({ status: "error", message: result.message });
  }

  request.documentChanges = result.data;
  return next();
}
