import { Router } from "express";
import {
  getDocumentTypes,
  getTeams,
} from "../controllers/teamController.js";

const router = Router();

router.get("/teams", getTeams);
router.get("/document-types", getDocumentTypes);

export default router;
