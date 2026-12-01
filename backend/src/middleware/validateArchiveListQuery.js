import { validateArchiveListQuery as parseArchiveListQuery } from "../validators/documentValidator.js";

export function validateArchiveListQuery({ allowTeamFilter = false } = {}) {
  return function archiveListQueryValidator(request, response, next) {
    const result = parseArchiveListQuery(request.query, { allowTeamFilter });
    if (!result.isValid) {
      return response.status(400).json({ status: "error", message: result.message });
    }

    request.archiveListQuery = result.data;
    return next();
  };
}
