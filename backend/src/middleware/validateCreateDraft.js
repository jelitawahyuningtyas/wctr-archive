import { validateCreateDraftInput } from "../validators/documentValidator.js";

export function validateCreateDraft(request, response, next) {
  const result = validateCreateDraftInput(request.body);
  if (!result.isValid) {
    return response.status(400).json({ status: "error", message: result.message });
  }
  request.draftInput = result.data;
  return next();
}
