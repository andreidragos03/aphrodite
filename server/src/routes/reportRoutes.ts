import express from "express";
import { 
  getDetailedReports, 
  getSmsUsageByMonth, 
  getSmsUsageLast12Months 
} from "../controllers/reportController";

const router = express.Router();

// Ruta pentru rapoarte detaliate (toate tab-urile)
router.get("/detailed", getDetailedReports);

// Rute pentru SMS statistics
router.get("/sms-monthly", getSmsUsageByMonth);
router.get("/sms-last-12-months", getSmsUsageLast12Months);

export default router;
