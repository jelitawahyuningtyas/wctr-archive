import { validateLoginInput } from "../validators/authValidator.js";

export function validateLogin(request, response, next) {
  const validationResult = validateLoginInput(request.body);

  if (!validationResult.isValid) {
    return response.status(400).json({
      status: "error",
      message: validationResult.message,
    });
  }

  request.loginInput = validationResult.data;
  return next();
}
