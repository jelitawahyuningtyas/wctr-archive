import {
  createUser,
  findTeamById,
  findUserForLogin,
  findUserByUsernameOrEmail,
} from "../repositories/userRepository.js";
import { hashPassword, verifyPassword } from "../utils/password.js";

function createSignupError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

export async function signupUser({ username, email, password, teamId }) {
  const team = await findTeamById(teamId);

  if (!team) {
    throw createSignupError("Tim yang dipilih tidak ditemukan.", 400);
  }

  const existingUser = await findUserByUsernameOrEmail(username, email);

  if (existingUser) {
    throw createSignupError("Username atau email sudah digunakan.", 409);
  }

  const passwordHash = await hashPassword(password);

  try {
    const user = await createUser({
      teamId,
      username,
      email,
      passwordHash,
    });

    return {
      ...user,
      team_name: team.team_name,
    };
  } catch (error) {
    if (error.code === "23505") {
      throw createSignupError("Username atau email sudah digunakan.", 409);
    }

    throw error;
  }
}

export async function loginUser({ username, password, teamId }) {
  const user = await findUserForLogin(username, teamId);

  if (!user) {
    return null;
  }

  const passwordMatches = await verifyPassword(user.password_hash, password);

  if (!passwordMatches) {
    return null;
  }

  return {
    user_id: user.user_id,
    user_name: user.user_name,
    email: user.email,
    team_id: user.team_id,
    team_name: user.team_name,
  };
}
