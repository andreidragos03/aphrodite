import { Request, Response } from "express";
import { getPrismaClient, getBusinessId } from "../utils/prismaClient";
import { checkAndUpdateStockNotifications } from "./notificationController";

export const getProductTypes = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    
    const productTypes = await prisma.productType.findMany({
      orderBy: { id: 'asc' }
    });

    res.json(productTypes);
  } catch (error) {
    console.error('Error fetching product types:', error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getProducts = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const { locationId, productTypeId } = req.query;
    
    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    const whereClause: any = {
      locationId: parseInt(locationId as string)
    };
    
    // Adaugă filtrarea pe tipul de produs dacă este specificat
    if (productTypeId) {
      whereClause.productTypeId = parseInt(productTypeId as string);
    }
    
    const products = await prisma.product.findMany({
      where: whereClause,
      include: {
        productType: true
      },
      orderBy: [
        {id: 'asc'}
      ]
    });

    res.json(products);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getProductById = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { locationId } = req.query;
  
  try {
    const prisma = getPrismaClient(req);
    
    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    const product = await prisma.product.findFirst({ 
      where: { 
        id: Number(id),
        locationId: parseInt(locationId as string)  // Filtrare pe locationId
      } 
    });
    
    if (!product) {

      return res.status(404).json({ message: "Product not found" });
    }
    

    res.json(product);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const addProduct = async (req: Request, res: Response) => {
  const { name, stock, salePrice, purchasePrice, locationId, productTypeId } = req.body;
  try {
    const prisma = getPrismaClient(req);
    
    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    // Verificăm dacă există deja un produs cu același nume în această locație
    const existingProduct = await prisma.product.findFirst({
      where: { 
        name,
        locationId: locationId  // Filtrare pe locationId
      }
    });

    if (existingProduct) {
      return res.status(400).json({ 
        message: "Există deja un produs cu acest nume!",
        field: "name"
      });
    }

    // Creează produsul cu locationId și productTypeId setat
    const newProduct = await prisma.product.create({
      data: {
        name: name.trim(),
        stock: parseInt(stock),
        // Pentru produsele de tip "Consum" (ID 2), prețul de vânzare este întotdeauna 0
        salePrice: productTypeId === 2 ? 0 : parseFloat(salePrice),
        purchasePrice: parseFloat(purchasePrice),
        locationId: locationId,
        productTypeId: productTypeId ? parseInt(productTypeId) : null
      },
      include: {
        productType: true
      }
    });

    await checkAndUpdateStockNotifications(req, newProduct.id, locationId);

    res.status(201).json(newProduct);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const updateProduct = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { name, stock, salePrice, purchasePrice, locationId, productTypeId } = req.body;
  try {
    const prisma = getPrismaClient(req);
    
    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    // Verificăm dacă produsul există în această locație
    const existingProduct = await prisma.product.findFirst({
      where: {
        id: Number(id),
        locationId: locationId  // Filtrare pe locationId
      }
    });
    
    if (!existingProduct) {
      return res.status(404).json({ message: "Product not found" });
    }
    
    // Verificăm dacă există alt produs cu același nume în această locație
    const duplicateProduct = await prisma.product.findFirst({
      where: { 
        name,
        id: { not: Number(id) },
        locationId: locationId  // Filtrare pe locationId
      }
    });

    if (duplicateProduct) {
      return res.status(400).json({ 
        message: "Există deja alt produs cu acest nume!",
        field: "name"
      });
    }

    // Actualizează produsul cu conversii corecte
    const updatedProduct = await prisma.product.update({
      where: { 
        id: Number(id)
      },
      data: {
        name: name.trim(),
        stock: parseInt(stock),
        // Pentru produsele de tip "Consum" (ID 2), prețul de vânzare este întotdeauna 0
        salePrice: productTypeId === 2 ? 0 : parseFloat(salePrice),
        purchasePrice: parseFloat(purchasePrice),
        productTypeId: productTypeId ? parseInt(productTypeId) : null
      },
      include: {
        productType: true
      }
    });

    await checkAndUpdateStockNotifications(req, updatedProduct.id, locationId);

    res.json(updatedProduct);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const deleteProduct = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { locationId } = req.query;
  
  try {
    const prisma = getPrismaClient(req);
    
    // Verificăm dacă locationId este în query sau body
    const locationIdValue = locationId || req.body?.locationId;
    
    if (!locationIdValue) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    // Verificăm dacă produsul este asociat cu servicii
    const serviceProductsCount = await prisma.serviceProducts.count({
      where: { 
        productId: Number(id),
        service: {
          locationId: parseInt(locationIdValue as string)  // Filtrare pe locationId prin relația cu service
        }
      }
    });
    
    if (serviceProductsCount > 0) {

      return res.status(400).json({ 
        message: "Nu puteți șterge acest produs deoarece este asociat cu servicii!" 
      });
    }
    
    await prisma.product.delete({ 
      where: { 
        id: Number(id)
      } 
    });
    

    res.json({ message: "Product deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const updateProductStock = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const { products, locationId } = req.body;
    
    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    const updates = Array.isArray(products) 
      ? products.map(item => 
          typeof item === 'number' 
            ? { id: item, quantity: 1 }
            : item
        )
      : [];

    await Promise.all(
      updates.map(async ({ id, quantity }) => {
        const updatedProduct = await prisma.product.update({
          where: { 
            id: Number(id)
          },
          data: {
            stock: {
              decrement: quantity
            }
          }
        });

        await checkAndUpdateStockNotifications(req, id, locationId);
      })
    );


    res.json({ message: "Stoc actualizat cu succes" });
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};
