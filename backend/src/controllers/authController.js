import { loginUser, signupUser } from "../services/authService.js";
import {
  clearSessionCookieOptions,
  sessionCookieName,
} from "../config/session.js";

function regenerateSession(request) {
  return new Promise((resolve, reject) => {
    request.session.regenerate((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

function saveSession(request) {
  return new Promise((resolve, reject) => {
    request.session.save((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

export async function signup(request, response) {
  try {
    const user = await signupUser(request.signupInput);

    return response.status(201).json({
      status: "ok",
      message: "Akun berhasil didaftarkan.",
      data: {
        user_id: user.user_id,
        user_name: user.user_name,
        email: user.email,
        team: {
          team_id: user.team_id,
          team_name: user.team_name,
        },
      },
    });
  } catch (error) {
    if (error.statusCode) {
      return response.status(error.statusCode).json({
        status: "error",
        message: error.message,
      });
    }

    console.error("Signup error:", error);

    return response.status(500).json({
      status: "error",
      message: "Pendaftaran gagal diproses.",
    });
  }
}

export async function login(request, response) {
  try {
    const user = await loginUser(request.loginInput);

    if (!user) {
      return response.status(401).json({
        status: "error",
        message: "Username, password, atau tim tidak sesuai.",
      });
    }

    // Ganti ID session setelah autentikasi untuk mencegah session fixation.
    await regenerateSession(request);
    request.session.user = user;
    await saveSession(request);

    return response.status(200).json({
      status: "ok",
      message: "Login berhasil.",
      data: user,
    });
  } catch (error) {
    console.error("Login error:", error);

    return response.status(500).json({
      status: "error",
      message: "Login gagal diproses.",
    });
  }
}

export function getCurrentUser(request, response) {
  return response.status(200).json({
    status: "ok",
    data: request.session?.user ?? null,
  });
}

export function logout(request, response) {
  request.session.destroy((error) => {
    if (error) {
      console.error("Logout error:", error);

      return response.status(500).json({
        status: "error",
        message: "Logout gagal diproses.",
      });
    }

    response.clearCookie(sessionCookieName, clearSessionCookieOptions);

    return response.status(200).json({
      status: "ok",
      message: "Logout berhasil.",
    });
  });
}
