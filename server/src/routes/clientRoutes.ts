import express from "express";
import { getClientTypes, getClients, getClientById, addClient, updateClient, deleteClient, findClient } from "../controllers/clientController";

const router = express.Router();

router.get("/clientTypes", getClientTypes);
router.get("/", getClients);
router.post("/", addClient);
router.post("/find", findClient);
router.get("/:id", getClientById);
router.post("/:id", updateClient);
router.delete("/:id", deleteClient);

export default router;