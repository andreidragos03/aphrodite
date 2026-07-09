import express from "express";
import { getProducts, getProductById, addProduct, updateProduct, deleteProduct, updateProductStock, getProductTypes } from "../controllers/productController";

const router = express.Router();

router.get("/", getProducts);
router.get("/product-types", getProductTypes);
router.post("/", addProduct);
router.post("/update-stock", updateProductStock);
router.get("/:id", getProductById);
router.post("/:id", updateProduct);
router.delete("/:id", deleteProduct);

export default router;