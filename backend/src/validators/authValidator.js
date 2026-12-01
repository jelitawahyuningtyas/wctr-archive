const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseTeamId(rawTeamId) {
  const teamId =
    typeof rawTeamId === "number" ||
    (typeof rawTeamId === "string" && /^[1-9]\d*$/.test(rawTeamId))
      ? Number(rawTeamId)
      : NaN;

  return Number.isSafeInteger(teamId) && teamId > 0 ? teamId : null;
}

function invalidInput(message) {
  return { isValid: false, message };
}

export function validateSignupInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return invalidInput(
      "Username, email, password, dan teamId wajib diisi dengan format yang benar."
    );
  }

  const { username, email, password } = input;
  const teamId = parseTeamId(input.teamId);

  if (
    typeof username !== "string" ||
    typeof email !== "string" ||
    typeof password !== "string" ||
    teamId === null
  ) {
    return invalidInput(
      "Username, email, password, dan teamId wajib diisi dengan format yang benar."
    );
  }

  const normalizedUsername = username.trim().toLowerCase();
  const normalizedEmail = email.trim().toLowerCase();

  if (
    normalizedUsername.length < 3 ||
    normalizedUsername.length > 100 ||
    normalizedEmail.length > 255 ||
    !EMAIL_PATTERN.test(normalizedEmail) ||
    password.length < 8 ||
    password.length > 128
  ) {
    return invalidInput(
      "Username harus 3-100 karakter, email harus valid, dan password harus 8-128 karakter."
    );
  }

  return {
    isValid: true,
    data: {
      username: normalizedUsername,
      email: normalizedEmail,
      password,
      teamId,
    },
  };
}

export function validateLoginInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return invalidInput(
      "Username, password, dan teamId wajib diisi dengan format yang benar."
    );
  }

  const { username, password } = input;
  const teamId = parseTeamId(input.teamId);

  if (
    typeof username !== "string" ||
    typeof password !== "string" ||
    teamId === null
  ) {
    return invalidInput(
      "Username, password, dan teamId wajib diisi dengan format yang benar."
    );
  }

  const normalizedUsername = username.trim().toLowerCase();

  if (
    normalizedUsername.length < 3 ||
    normalizedUsername.length > 100 ||
    password.length < 8 ||
    password.length > 128
  ) {
    return invalidInput(
      "Username harus 3-100 karakter dan password harus 8-128 karakter."
    );
  }

  return {
    isValid: true,
    data: {
      username: normalizedUsername,
      password,
      teamId,
    },
  };
}
