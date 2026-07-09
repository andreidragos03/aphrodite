import { Request, Response } from "express";
import { getPrismaClient, getBusinessId } from "../utils/prismaClient";
import { createCashRegisterDriver } from "../utils/cashRegister/cashRegisterDrivers";
import { CashRegisterConfig } from "../utils/cashRegister/types";

export const getLocations = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    // Obținem locațiile filtrate pe businessId
    const locations = await prisma.location.findMany({
      where: {
        businessId: businessId
      },
      include: {
        business: {
          select: {
            id: true,
            name: true
          }
        },
        _count: {
          select: {
            employees: true,
            products: true,
            services: true,
            appointments: true
          }
        }
      },
      orderBy: {
        id: 'asc'
      }
    });

    res.json(locations);
  } catch (error) {
    console.error("Eroare la obținerea locațiilor:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getLocationById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);

    const location = await prisma.location.findFirst({
      where: {
        id: parseInt(id),
        businessId: businessId // Verificăm că locația aparține business-ului curent
      },
      include: {
        business: {
          select: {
            id: true,
            name: true
          }
        },
        employees: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeType: {
              select: {
                name: true
              }
            }
          }
        },

        products: {
          select: {
            id: true,
            name: true,
            stock: true
          }
        },
        services: {
          select: {
            id: true,
            name: true,
            price: true
          }
        },
        schedule: true,
        _count: {
          select: {
            appointments: true,
            earnings: true,
            expenses: true
          }
        }
      }
    });

    if (!location) {
      return res.status(404).json({ message: "Locația nu a fost găsită" });
    }

    res.json(location);
  } catch (error) {
    console.error("Eroare la obținerea locației:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const addLocation = async (req: Request, res: Response) => {
  try {
    const { name, address, city, email, phone } = req.body;
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);

    // Validare date obligatorii
    if (!name || !address || !city || !email || !phone) {
      return res.status(400).json({ 
        message: "Toate câmpurile sunt obligatorii: name, address, city, email, phone" 
      });
    }

    // Verifică dacă există deja o locație cu același nume pentru acest business
    const existingLocation = await prisma.location.findFirst({
      where: {
        name: name,
        businessId: businessId
      }
    });

    if (existingLocation) {
      return res.status(400).json({ 
        message: "Există deja o locație cu acest nume pentru acest business" 
      });
    }

    const newLocation = await prisma.location.create({
      data: {
        name,
        address,
        city,
        email,
        phone,
        businessId: businessId
      },
      include: {
        business: {
          select: {
            id: true,
            name: true
          }
        }
      }
    });

    res.status(201).json(newLocation);
  } catch (error: any) {
    console.error("Eroare la adăugarea locației:", error);
    
    // Gestionare erori specifice Prisma
    if (error.code === 'P2002') {
      return res.status(400).json({ 
        message: "Există deja o locație cu aceste date" 
      });
    }
    
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const updateLocation = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name, address, city, email, phone } = req.body;
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);

    // Verifică dacă locația există și aparține business-ului curent
    const existingLocation = await prisma.location.findFirst({
      where: {
        id: parseInt(id),
        businessId: businessId
      }
    });

    if (!existingLocation) {
      return res.status(404).json({ message: "Locația nu a fost găsită" });
    }

    // Dacă se schimbă numele, verifică că nu există deja alt nume identic
    if (name && name !== existingLocation.name) {
      const duplicateLocation = await prisma.location.findFirst({
        where: {
          name: name,
          businessId: businessId,
          id: { not: parseInt(id) }
        }
      });

      if (duplicateLocation) {
        return res.status(400).json({ 
          message: "Există deja o locație cu acest nume pentru acest business" 
        });
      }
    }

    const updatedLocation = await prisma.location.update({
      where: {
        id: parseInt(id)
      },
      data: {
        ...(name && { name }),
        ...(address && { address }),
        ...(city && { city }),
        ...(email && { email }),
        ...(phone && { phone })
      },
      include: {
        business: {
          select: {
            id: true,
            name: true
          }
        }
      }
    });

    res.json(updatedLocation);
  } catch (error: any) {
    console.error("Eroare la actualizarea locației:", error);
    
    if (error.code === 'P2002') {
      return res.status(400).json({ 
        message: "Există deja o locație cu aceste date" 
      });
    }
    
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const deleteLocation = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);

    // Verifică dacă locația există și aparține business-ului curent
    const existingLocation = await prisma.location.findFirst({
      where: {
        id: parseInt(id),
        businessId: businessId
      },
      include: {
        _count: {
          select: {
            employees: true,
            products: true,
            services: true,
            appointments: true,
            earnings: true,
            expenses: true
          }
        }
      }
    });

    if (!existingLocation) {
      return res.status(404).json({ message: "Locația nu a fost găsită" });
    }

    // Verifică dacă locația are date asociate
    const hasAssociatedData = 
      existingLocation._count.employees > 0 ||
      existingLocation._count.products > 0 ||
      existingLocation._count.services > 0 ||
      existingLocation._count.appointments > 0 ||
      existingLocation._count.earnings > 0 ||
      existingLocation._count.expenses > 0;

    if (hasAssociatedData) {
      return res.status(400).json({ 
        message: "Nu se poate șterge locația. Există date asociate (angajați, produse, servicii, programări, venituri sau cheltuieli).",
        associatedData: existingLocation._count
      });
    }

    await prisma.location.delete({
      where: {
        id: parseInt(id)
      }
    });

    res.json({ message: "Locația a fost ștearsă cu succes" });
  } catch (error: any) {
    console.error("Eroare la ștergerea locației:", error);
    
    if (error.code === 'P2003') {
      return res.status(400).json({ 
        message: "Nu se poate șterge locația. Există relații cu alte entități." 
      });
    }
    
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const findLocation = async (req: Request, res: Response) => {
  try {
    const { searchTerm } = req.body;
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);

    if (!searchTerm) {
      return res.status(400).json({ message: "Termenul de căutare este obligatoriu" });
    }

    const locations = await prisma.location.findMany({
      where: {
        businessId: businessId,
        OR: [
          {
            name: {
              contains: searchTerm,
              mode: 'insensitive'
            }
          },
          {
            address: {
              contains: searchTerm,
              mode: 'insensitive'
            }
          },
          {
            city: {
              contains: searchTerm,
              mode: 'insensitive'
            }
          },
          {
            email: {
              contains: searchTerm,
              mode: 'insensitive'
            }
          },
          {
            phone: {
              contains: searchTerm,
              mode: 'insensitive'
            }
          }
        ]
      },
      include: {
        business: {
          select: {
            id: true,
            name: true
          }
        },
        _count: {
          select: {
            employees: true,
            products: true,
            services: true,
            appointments: true
          }
        }
      },
      orderBy: {
        name: 'asc'
      }
    });

    res.json(locations);
  } catch (error) {
    console.error("Eroare la căutarea locațiilor:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

// Endpoint pentru configurarea casei de marcat pentru o locație
export const updateCashRegisterConfig = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { 
    cashRegisterEnabled, 
    cashRegisterProvider,
    cashRegisterUrl, 
    cashRegisterApiKey, 
    cashRegisterStoreId
  } = req.body;

  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);

    // Verificăm că locația aparține businessului curent
    const existingLocation = await prisma.location.findFirst({
      where: {
        id: parseInt(id),
        businessId: businessId
      }
    });

    if (!existingLocation) {
      return res.status(404).json({ message: "Locația nu a fost găsită" });
    }

    // Actualizăm configurația casei de marcat
    const updatedLocation = await prisma.location.update({
      where: { id: parseInt(id) },
      data: {
        cashRegisterEnabled: cashRegisterEnabled ?? false,
        cashRegisterProvider: cashRegisterProvider || '',
        cashRegisterUrl,
        cashRegisterApiKey,
        cashRegisterStoreId
      }
    });

    res.json(updatedLocation);
  } catch (error) {
    console.error("Eroare la actualizarea configurației casei de marcat:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

// Endpoint pentru testarea conexiunii cu casa de marcat
export const testCashRegisterConnection = async (req: Request, res: Response) => {
  const { id } = req.params;

  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);

    // Preluăm configurația locației
    const location = await prisma.location.findFirst({
      where: {
        id: parseInt(id),
        businessId: businessId
      },
      select: {
        cashRegisterEnabled: true,
        cashRegisterProvider: true,
        cashRegisterUrl: true,
        cashRegisterApiKey: true,
        cashRegisterStoreId: true,
        business: {
          select: {
            isVatPayer: true
          }
        }
      }
    });

    if (!location) {
      return res.status(404).json({ message: "Locația nu a fost găsită" });
    }

    if (!location.cashRegisterEnabled) {
      return res.status(400).json({ 
        message: "Casa de marcat nu este activată pentru această locație" 
      });
    }

    const locationConfig: CashRegisterConfig = {
      enabled: location.cashRegisterEnabled,
      provider: (location.cashRegisterProvider as any) || 'generic',
      url: location.cashRegisterUrl || '',
      apiKey: location.cashRegisterApiKey || '',
      storeId: location.cashRegisterStoreId || '',
      vatRate: location.business.isVatPayer ? 19.0 : 0
    };

    const cashRegisterDriver = createCashRegisterDriver(locationConfig);
    const statusCheck = await cashRegisterDriver.checkStatus();

    res.json({
      online: statusCheck.online,
      message: statusCheck.online ? "Casa de marcat este online și funcționează" : statusCheck.error,
      error: statusCheck.error
    });

  } catch (error) {
    console.error("Eroare la testarea conexiunii cu casa de marcat:", error);
    res.status(500).json({ 
      online: false,
      message: "Eroare la testarea conexiunii",
      error: error instanceof Error ? error.message : "Eroare necunoscută"
    });
  }
};

// Endpoint pentru actualizarea detaliilor locației și programului
export const updateLocationDetailsAndSchedule = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { 
      name, 
      address, 
      city, 
      email, 
      phone,
      yearlyReducedDays,
      yearlyClosedDays,
      cashRegisterEnabled,
      cashRegisterProvider,
      cashRegisterUrl,
      cashRegisterApiKey,
      cashRegisterStoreId,
      vatRate
    } = req.body;

    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);

    // Verificăm că locația aparține businessului curent
    const existingLocation = await prisma.location.findFirst({
      where: {
        id: parseInt(id),
        businessId: businessId
      }
    });

    if (!existingLocation) {
      return res.status(404).json({ message: "Locația nu a fost găsită" });
    }

    // Actualizăm detaliile locației
    const updatedLocation = await prisma.location.update({
      where: { id: parseInt(id) },
      data: {
        ...(name && { name }),
        ...(address && { address }),
        ...(city && { city }),
        ...(email && { email }),
        ...(phone && { phone }),
        ...(cashRegisterEnabled !== undefined && { cashRegisterEnabled }),
        ...(cashRegisterProvider !== undefined && { cashRegisterProvider }),
        ...(cashRegisterUrl !== undefined && { cashRegisterUrl }),
        ...(cashRegisterApiKey !== undefined && { cashRegisterApiKey }),
        ...(cashRegisterStoreId !== undefined && { cashRegisterStoreId }),
        ...(vatRate !== undefined && { vatRate })
      }
    });

    // Actualizăm programul (schedule) dacă este furnizat
    if (yearlyReducedDays !== undefined || yearlyClosedDays !== undefined) {
      // Verifică dacă există deja un program pentru această locație
      const existingSchedule = await prisma.schedule.findUnique({
        where: { locationId: parseInt(id) }
      });

      if (existingSchedule) {
        // Actualizează programul existent
        await prisma.schedule.update({
          where: { id: existingSchedule.id },
          data: {
            ...(yearlyReducedDays !== undefined && { yearlyReducedDays: yearlyReducedDays || [] }),
            ...(yearlyClosedDays !== undefined && { yearlyClosedDays: yearlyClosedDays || [] })
          } as any
        });
      } else {
        // Creează un program nou
        await prisma.schedule.create({
          data: {
            yearlyReducedDays: yearlyReducedDays || [],
            yearlyClosedDays: yearlyClosedDays || [],
            locationId: parseInt(id)
          } as any
        });
      }
    }

    res.json(updatedLocation);
  } catch (error) {
    console.error("Eroare la actualizarea detaliilor locației:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};