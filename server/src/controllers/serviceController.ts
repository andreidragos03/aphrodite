import { Request, Response } from "express";
import { getPrismaClient, getBusinessId } from "../utils/prismaClient";

export const getServiceTypes = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const serviceTypes = await prisma.serviceType.findMany({
      orderBy: {
        id: 'asc'
      }
    });
    

    res.json(serviceTypes);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getServices = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const { locationId } = req.query;
    
    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    const services = await prisma.service.findMany({
      where: {
        locationId: parseInt(locationId as string)  // Filtrare pe locationId
      },
      include: {
        serviceType: true,
        serviceProducts: {
          include: {
            product: true
          }
        }
      },
      orderBy: [
        {id: 'asc'}
      ]
    });


    res.json(services);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getServiceById = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { locationId } = req.query;
  
  try {
    const prisma = getPrismaClient(req);
    
    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    const service = await prisma.service.findFirst({ 
      where: { 
        id: Number(id),
        locationId: parseInt(locationId as string)  // Filtrare pe locationId
      },
      include: {
        serviceType: true,
        serviceProducts: {
          include: {
            product: true
          }
        }
      }
    });
    
    if (!service) {

      return res.status(404).json({ message: "Service not found" });
    }
    

    res.json(service);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const addService = async (req: Request, res: Response) => {
  const { name, duration, price, serviceTypeId, products, locationId } = req.body;
  try {
    const prisma = getPrismaClient(req);
    
    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    // Verificăm dacă există deja un serviciu cu același nume în această locație și categorie
    const existingService = await prisma.service.findFirst({
      where: { 
        name,
        locationId: locationId,  // Filtrare pe locationId
        serviceTypeId: serviceTypeId  // Filtrare pe serviceTypeId (categoria)
      }
    });

    if (existingService) {

      return res.status(400).json({ 
        message: "Există deja un serviciu cu acest nume!",
        field: "name"
      });
    }

    // Creează serviciul cu locationId setat
    const newService = await prisma.service.create({
      data: {
        name,
        duration,
        price,
        serviceTypeId,
        locationId: locationId  // Setează locationId din request
      },
    });

    // Adăugăm produsele pentru serviciu dacă sunt furnizate
    if (products && Array.isArray(products) && products.length > 0) {
      const serviceProductsData = products.map((productId: number) => ({
        serviceId: newService.id,
        productId: productId
      }));
      
      await prisma.serviceProducts.createMany({
        data: serviceProductsData
      });
    }


    res.status(201).json(newService);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const updateService = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { name, duration, price, serviceTypeId, products, locationId } = req.body;
  try {
    const prisma = getPrismaClient(req);
    
    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    // Verificăm dacă serviciul există în această locație
    const existingService = await prisma.service.findFirst({
      where: {
        id: Number(id),
        locationId: locationId  // Filtrare pe locationId
      }
    });
    
    if (!existingService) {
      return res.status(404).json({ message: "Service not found" });
    }
    
    // Verificăm dacă există alt serviciu cu același nume în această locație și categorie
    const duplicateService = await prisma.service.findFirst({
      where: { 
        name,
        id: { not: Number(id) },
        locationId: locationId,  // Filtrare pe locationId
        serviceTypeId: serviceTypeId  // Filtrare pe serviceTypeId (categoria)
      }
    });

    if (duplicateService) {

      return res.status(400).json({ 
        message: "Există deja alt serviciu cu acest nume!",
        field: "name"
      });
    }

    // Actualizează serviciul
    const updatedService = await prisma.service.update({
      where: { 
        id: Number(id)
      },
      data: {
        name,
        duration,
        price,
        serviceTypeId,
      },
    });

    // Actualizăm produsele pentru serviciu
    if (products && Array.isArray(products)) {
      // Șterge toate produsele existente pentru serviciu
      await prisma.serviceProducts.deleteMany({
        where: {
          serviceId: Number(id)
        }
      });
      
      // Adaugă noile produse
      if (products.length > 0) {
        const serviceProductsData = products.map((productId: number) => ({
          serviceId: Number(id),
          productId: productId
        }));
        
        await prisma.serviceProducts.createMany({
          data: serviceProductsData
        });
      }
    }


    res.json(updatedService);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const deleteService = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { locationId } = req.query;
  
  try {
    const prisma = getPrismaClient(req);
    
    // Verificăm dacă locationId este în query sau body
    const locationIdValue = locationId || req.body?.locationId;
    
    if (!locationIdValue) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    // Verificăm dacă serviciul are programări în această locație
    const appointmentServicesCount = await prisma.appointmentServices.count({
      where: { 
        serviceId: Number(id),
        appointment: {
          locationId: parseInt(locationIdValue as string)  // Filtrare pe locationId prin relația cu appointment
        }
      }
    });
    
    if (appointmentServicesCount > 0) {

      return res.status(400).json({ 
        message: "Nu puteți șterge acest serviciu deoarece are programări asociate!" 
      });
    }
    
    await prisma.service.delete({ 
      where: { 
        id: Number(id)
      } 
    });
    

    res.json({ message: "Service deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};
