import { Router } from "express";
import {
  getCurrentUser,
  login,
  logout,
  signup,
} from "../controllers/authController.js";
import { validateLogin } from "../middleware/validateLogin.js";
import { validateSignup } from "../middleware/validateSignup.js";

const router = Router();

router.post("/signup", validateSignup, signup);
router.post("/login", validateLogin, login);
router.post("/logout", logout);
// Endpoint ini hanya memeriksa apakah sesi ada; tanpa sesi, kembalikan null.
router.get("/me", getCurrentUser);

export default router;
