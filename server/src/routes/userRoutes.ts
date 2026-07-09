import express from "express";
import { loginUser, requestPasswordReset, resetPassword, getUserPermissions, getUsername } from "../controllers/userController";

const router = express.Router();

router.post("/login", loginUser);
router.post("/reset-password-request", requestPasswordReset);
router.post("/reset-password/:token", resetPassword);
router.get("/permissions/:id", getUserPermissions);
router.get("/username/:id", getUsername);

export default router;