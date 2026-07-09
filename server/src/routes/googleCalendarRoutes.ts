import express from "express";
import { getAuthUrl, handleAuthCallback, syncAppointments, getSyncStatus, disableSync } from "../controllers/googleCalendarController";

const router = express.Router();

router.get("/auth", getAuthUrl);
router.get("/callback", handleAuthCallback);
router.post("/sync", syncAppointments);
router.get("/status", getSyncStatus);
router.post("/disable", disableSync);

export default router;
