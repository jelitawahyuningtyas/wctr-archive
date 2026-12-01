import { Router } from "express";
import { getNotifications, markNotificationRead } from "../controllers/notificationController.js";
import { requireAuth } from "../middleware/requireAuth.js";

const router = Router();
router.use(requireAuth);
router.get("/", getNotifications);
router.patch("/:notificationId/read", markNotificationRead);

export default router;
