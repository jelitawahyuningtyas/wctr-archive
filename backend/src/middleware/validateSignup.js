import { validateSignupInput } from "../validators/authValidator.js";

export function validateSignup(request, response, next) {
  const validationResult = validateSignupInput(request.body);

  if (!validationResult.isValid) {
    return response.status(400).json({
      status: "error",
      message: validationResult.message,
    });
  }

  request.signupInput = validationResult.data;
  return next();
}
