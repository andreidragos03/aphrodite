import express from "express";
import { getGroups, getGroupById, addGroup, updateGroup, deleteGroup, getAllPermissions, getAvailableUsers } from "../controllers/groupController";

const router = express.Router();

router.get("/", getGroups);
router.post("/", addGroup);
router.get("/permissions", getAllPermissions);
router.get("/available-users", getAvailableUsers);
router.get("/available-users/:groupId", getAvailableUsers);
router.get("/:id", getGroupById);
router.post("/:id", updateGroup);
router.delete("/:id", deleteGroup);

export default router;