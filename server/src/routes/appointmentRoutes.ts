import express from "express";
import { getAppointmentStatuses, getAppointments, getAppointmentById, addAppointment, updateAppointment, deleteAppointment, finishAppointment, cancelAppointment } from "../controllers/appointmentController";

const router = express.Router();

router.get("/appointmentStatuses", getAppointmentStatuses);
router.get("/", getAppointments);
router.post("/", addAppointment);
router.get("/:id", getAppointmentById);
router.post("/:id", updateAppointment);
router.delete("/:id", deleteAppointment);
router.post("/:id/finish", finishAppointment);
router.post("/:id/cancel", cancelAppointment);

export default router;