import express from "express";
import { 
  reserveSlot, 
  releaseSlot, 
  getActiveLocks,
  extendLock
} from "../controllers/slotLockController";

const router = express.Router();

// Rezervă temporar un slot
router.post("/reserve", reserveSlot);

// Eliberează un slot rezervat
router.delete("/release", releaseSlot);

// Obține lock-urile active
router.get("/", getActiveLocks);

// Prelungește un lock existent
router.post("/extend", extendLock);

export default router;

