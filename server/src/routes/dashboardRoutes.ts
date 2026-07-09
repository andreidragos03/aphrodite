import express from "express";
import { getStatistics, getDailyStatistics } from "../controllers/dashboardController";

const router = express.Router();

// Ruta pentru statistici zilnice (Dashboard nou)
router.get("/daily", getDailyStatistics);

// Ruta pentru statistici detaliate (va fi deprecată în favoarea rapoartelor)
router.get("/", getStatistics);

export default router;