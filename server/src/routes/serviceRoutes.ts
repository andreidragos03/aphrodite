import express from "express";
import { getServiceTypes, getServices, getServiceById, addService, updateService, deleteService } from "../controllers/serviceController";

const router = express.Router();

router.get("/service-types", getServiceTypes);
router.get("/", getServices);
router.post("/", addService);
router.get("/:id", getServiceById);
router.post("/:id", updateService);
router.delete("/:id", deleteService);

export default router;