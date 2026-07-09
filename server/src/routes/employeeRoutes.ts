import express from "express";
import { getEmployeeTypes, getEmployees, getEmployeeById, addEmployee, updateEmployee, deleteEmployee, getEmployeeAutocomplete } from "../controllers/employeeController";

const router = express.Router();

router.get("/employeeTypes", getEmployeeTypes);
router.get("/employee-autocomplete", getEmployeeAutocomplete);
router.get("/", getEmployees);
router.post("/", addEmployee);
router.get("/:id", getEmployeeById);
router.post("/:id", updateEmployee);
router.delete("/:id", deleteEmployee);

export default router;