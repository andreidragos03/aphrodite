import express from "express";
import { getEarnings, getEarningById, addEarning, reissueFiscalReceipt, issueInvoice, generateReportX, generateReportZ } from "../controllers/earningController";

const router = express.Router();

// router.get("/types", getEarningTypes); - eliminat, nu mai avem tipuri
router.get("/", getEarnings);
router.get("/:id", getEarningById);
router.post("/", addEarning);
router.post("/:id/fiscal-receipt", reissueFiscalReceipt);
router.post("/:earningId/invoice", issueInvoice);

// Rute pentru rapoartele X și Z
router.post("/reports/x", generateReportX);
router.post("/reports/z", generateReportZ);

export default router; 