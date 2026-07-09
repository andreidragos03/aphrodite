import express from "express";
import { 
  getLocations, 
  getLocationById, 
  addLocation, 
  updateLocation, 
  deleteLocation, 
  findLocation,
  updateCashRegisterConfig,
  testCashRegisterConnection,
  updateLocationDetailsAndSchedule
} from "../controllers/locationController";

const router = express.Router();

router.get("/", getLocations);
router.post("/", addLocation);
router.post("/find", findLocation);
router.get("/:id", getLocationById);
router.post("/:id", updateLocation);
router.delete("/:id", deleteLocation);

// Endpoint-uri pentru casa de marcat
router.put("/:id/cash-register", updateCashRegisterConfig);
router.post("/:id/cash-register/test", testCashRegisterConnection);

// Endpoint pentru actualizarea detaliilor locației și programului
router.put("/:id/details-and-schedule", updateLocationDetailsAndSchedule);

export default router;