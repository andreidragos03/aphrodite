import { Request, Response } from "express";
import { getPrismaClient, getBusinessId, getBusinessFilteredPrisma } from "../utils/prismaClient";
import bcrypt from "bcryptjs";

export const getEmployeeTypes = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const employeeTypes = await prisma.employeeType.findMany({
      orderBy: {
        id: 'asc'
      }
    });
    

    res.json(employeeTypes);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};



export const getEmployees = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    const { locationId } = req.query;
    
    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    // Obținem business-ul pentru locația curentă
    const location = await prisma.location.findUnique({
      where: { id: parseInt(locationId as string) },
      select: { businessId: true }
    });

    if (!location) {
      return res.status(404).json({ message: "Locația nu a fost găsită" });
    }

    const employees = await prisma.employee.findMany({
      where: {
        isWorking: true,  // Doar angajații activi
        OR: [
          {
            locationId: parseInt(locationId as string)  // Angajați specifici locației
          },
          {
            locationId: null,  // Administratori fără locație specifică
            employeeType: {
              name: "Administrator"
            },
            // Verificăm că administratorul aparține aceluiași business prin User
            user: {
              group: {
                businessId: location.businessId
              }
            }
          }
        ]
      },
      include: {
        employeeType: true,
        employeeServices: {
          include: {
            service: true
          }
        },
        user: {
          include: {
            group: true
          }
        }
      },
      orderBy: {
        lastName: 'asc',
      },
    });
    

    res.json(employees);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getEmployeeById = async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    const employee = await prisma.employee.findFirst({ 
      where: { 
        id: Number(id),
        OR: [
          {
            location: {
              businessId: businessId  // Filtrare pe businessId prin location
            }
          },
          {
            locationId: null,  // Pentru administratori care nu au locationId
            user: {
              group: {
                businessId: businessId  // Filtrare pe businessId prin user.group
              }
            }
          }
        ]
      },
      include: {
        employeeType: true,
        user: true,
        employeeServices: {
          include: {
            service: true
          }
        }
      }
    });
    
    if (!employee) {

      return res.status(404).json({ message: "Employee not found" });
    }
    

    res.json(employee);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const addEmployee = async (req: Request, res: Response) => {
  const { firstName, lastName, employeeTypeId, phone, email, schedule, selectedServices, locationId, isAlsoSpecialist } = req.body;
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    // Validăm că locationId este obligatoriu pentru angajații din interfață
    if (!locationId) {
      return res.status(400).json({ 
        message: "locationId este obligatoriu pentru adăugarea angajaților" 
      });
    }
    
    // Verificăm că locația aparține business-ului curent
    const location = await prisma.location.findFirst({
      where: { 
        id: locationId, 
        businessId: businessId 
      }
    });
    
    if (!location) {
      return res.status(400).json({ 
        message: "Locația specificată nu aparține acestui business" 
      });
    }
    
    // Verificăm limita de angajați activi pe baza abonamentului
    const business = await prisma.business.findUnique({
      where: { id: businessId }
    });
    
    if (!business) {
      return res.status(404).json({ message: "Business not found" });
    }
    
    // Numărăm angajații activi din business (exclusiv administratorii)
    const activeEmployeesCount = await prisma.employee.count({
      where: { 
        location: {
          businessId: businessId
        },
        isWorking: true,
        employeeType: {
          name: { not: "Administrator" }
        }
      }
    });
    
    // Verificăm limita pe baza abonamentului
    let maxEmployees = 0;
    let subscriptionName = "";
    switch (business.subscriptionTypeId) {
      case 1: // Basic
        maxEmployees = 5;
        subscriptionName = "Basic";
        break;
      case 2: // Pro
        maxEmployees = 10;
        subscriptionName = "Pro";
        break;
      case 3: // Elite
        maxEmployees = -1; // Nelimitați
        subscriptionName = "Elite";
        break;
    }
    
    if (maxEmployees !== -1 && activeEmployeesCount >= maxEmployees) {
      return res.status(400).json({ 
        message: `Ați atins limita de ${maxEmployees} angajați activi pentru abonamentul ${subscriptionName}. Upgradați abonamentul pentru a adăuga mai mulți angajați.`
      });
    }
    
    // Verificăm dacă există deja un angajat cu același email în orice locație din business
    const existingEmployeeWithEmail = await prisma.employee.findFirst({
      where: { 
        email
        // Nu mai filtrăm pe businessId - verificăm în toate locațiile
      }
    });
    
    const existingEmployeeWithPhone = await prisma.employee.findFirst({
      where: { 
        phone
        // Nu mai filtrăm pe businessId - verificăm în toate locațiile
      }
    });
    
    if (existingEmployeeWithEmail && existingEmployeeWithPhone) {
      return res.status(400).json({ 
        message: "Există deja un angajat cu acest email și număr de telefon!",
        fields: ["email", "phone"]
      });
    }
    
    if (existingEmployeeWithEmail) {
      return res.status(400).json({ 
        message: "Există deja un angajat cu acest email!",
        field: "email"
      });
    }
    
    if (existingEmployeeWithPhone) {
      return res.status(400).json({ 
        message: "Există deja un angajat cu acest număr de telefon!",
        field: "phone"
      });
    }
    
    // Creează angajatul cu locationId obligatoriu
    const newEmployee = await prisma.employee.create({
      data: {
        firstName,
        lastName,
        employeeTypeId,
        phone,
        email,
        schedule,
        locationId: locationId,
        isAlsoSpecialist: isAlsoSpecialist || false
      },
    });
    
    // Adăugăm serviciile pentru angajat dacă sunt furnizate
    if (selectedServices && Array.isArray(selectedServices) && selectedServices.length > 0) {
      const employeeServicesData = selectedServices.map((serviceId: number) => ({
        employeeId: newEmployee.id,
        serviceId: serviceId
      }));
      
      await prisma.employeeServices.createMany({
        data: employeeServicesData
      });
    }
    
    // Creează automat un user pentru angajat cu parolă default
    const defaultPassword = "aphrodite2025$";
    const hashedPassword = await bcrypt.hash(defaultPassword, 10);
    
    // Verificăm dacă angajatul este administrator și îl asociem la grupul Administratori
    let groupId: number | null = null;
    if (employeeTypeId) {
      const employeeType = await prisma.employeeType.findUnique({
        where: { id: employeeTypeId }
      });
      
      if (employeeType && employeeType.name === "Administrator") {
        // Găsim grupul Administratori pentru acest business
        const adminGroup = await prisma.group.findFirst({
          where: {
            name: "Administratori",
            businessId: businessId
          }
        });
        
        if (adminGroup) {
          groupId = adminGroup.id;
        }
      }
    }
    
    await prisma.user.create({
      data: {
        employeeId: newEmployee.id,
        password: hashedPassword,
        groupId: groupId
      }
    });
    

    res.status(201).json({
      ...newEmployee,
      message: `Angajatul a fost creat cu succes! Parola default este: ${defaultPassword}`
    });
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const updateEmployee = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { firstName, lastName, employeeTypeId, phone, email, schedule, isWorking, selectedServices, locationId, isAlsoSpecialist } = req.body;
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    // Verificăm dacă angajatul există în acest business
    const existingEmployee = await prisma.employee.findFirst({
      where: {
        id: Number(id),
        location: {
          businessId: businessId  // Filtrare pe businessId prin location
        }
      }
    });
    
    if (!existingEmployee) {
      return res.status(404).json({ message: "Employee not found" });
    }
    
    // Validăm locationId dacă este furnizat
    if (locationId !== undefined) {
      const location = await prisma.location.findFirst({
        where: { 
          id: locationId, 
          businessId: businessId 
        }
      });
      
      if (!location) {
        return res.status(400).json({ 
          message: "Locația specificată nu aparține acestui business" 
        });
      }
    }
    
    // Verificăm dacă există alt angajat cu același email în orice locație din business
    const existingEmployeeWithEmail = await prisma.employee.findFirst({
      where: { 
        email,
        id: { not: Number(id) }
        // Nu mai filtrăm pe businessId - verificăm în toate locațiile
      }
    });
    
    const existingEmployeeWithPhone = await prisma.employee.findFirst({
      where: { 
        phone,
        id: { not: Number(id) }
        // Nu mai filtrăm pe businessId - verificăm în toate locațiile
      }
    });
    
    if (existingEmployeeWithEmail && existingEmployeeWithPhone) {

      return res.status(400).json({ 
        message: "Există deja un angajat cu acest email și număr de telefon!",
        fields: ["email", "phone"]
      });
    }
    
    if (existingEmployeeWithEmail) {

      return res.status(400).json({ 
        message: "Există deja un angajat cu acest email!",
        field: "email"
      });
    }
    
    if (existingEmployeeWithPhone) {

      return res.status(400).json({ 
        message: "Există deja un angajat cu acest număr de telefon!",
        field: "phone"
      });
    }
    
    // Actualizează angajatul
    const updatedEmployee = await prisma.employee.update({
      where: { 
        id: Number(id)
      },
      data: {
        firstName,
        lastName,
        employeeTypeId,
        phone,
        email,
        schedule,
        isWorking,
        isAlsoSpecialist: isAlsoSpecialist !== undefined ? isAlsoSpecialist : false,
        ...(locationId !== undefined && { locationId: locationId })
      },
    });
    
    // Actualizăm serviciile pentru angajat
    if (selectedServices && Array.isArray(selectedServices)) {
      // Șterge toate serviciile existente pentru angajat
      await prisma.employeeServices.deleteMany({
        where: {
          employeeId: Number(id)
        }
      });
      
      // Adaugă noile servicii
      if (selectedServices.length > 0) {
        const employeeServicesData = selectedServices.map((serviceId: number) => ({
          employeeId: Number(id),
          serviceId: serviceId
        }));
        
        await prisma.employeeServices.createMany({
          data: employeeServicesData
        });
      }
    }
    
    // Verificăm dacă angajatul este administrator și actualizăm grupul utilizatorului
    if (employeeTypeId) {
      const employeeType = await prisma.employeeType.findUnique({
        where: { id: employeeTypeId }
      });
      
      if (employeeType && employeeType.name === "Administrator") {
        // Găsim grupul Administratori pentru acest business
        const adminGroup = await prisma.group.findFirst({
          where: {
            name: "Administratori",
            businessId: businessId
          }
        });
        
        if (adminGroup) {
          // Actualizăm utilizatorul să fie în grupul Administratori
          await prisma.user.updateMany({
            where: {
              employeeId: Number(id)
            },
            data: {
              groupId: adminGroup.id
            }
          });
        }
      }
    }

    res.json(updatedEmployee);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const deleteEmployee = async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    // Verificăm dacă angajatul există în acest business
    const employee = await prisma.employee.findFirst({
      where: {
        id: Number(id),
        location: {
          businessId: businessId
        }
      }
    });
    
    if (!employee) {
      return res.status(404).json({ 
        message: "Angajatul nu a fost găsit!" 
      });
    }
    
    // Șterge userul asociat cu angajatul (dacă există)
    await prisma.user.deleteMany({
      where: {
        employeeId: Number(id)
      }
    });
    
    // Setează angajatul ca inactiv în loc să-l șteargă complet
    await prisma.employee.update({ 
      where: { 
        id: Number(id)
      },
      data: {
        isWorking: false
      }
    });
    

    res.json({ message: "Angajatul a fost dezactivat cu succes!" });
  } catch (error) {
    console.error("Eroare la dezactivarea angajatului:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getEmployeeAutocomplete = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    const { query, locationId } = req.query;
    
    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    const employees = await prisma.employee.findMany({
      where: {
        locationId: parseInt(locationId as string),  // Filtrare pe locationId
        isWorking: true, // Doar angajații activi
        OR: [
          // Includ angajații de tip Specialist
          {
            employeeType: {
              name: "Specialist"
            }
          },
          // Includ angajații care au isAlsoSpecialist: true (indiferent de tipul lor)
          {
            isAlsoSpecialist: true
          }
        ],
        AND: [
          {
            OR: [
              { firstName: { contains: query as string || '', mode: 'insensitive' } },
              { lastName: { contains: query as string || '', mode: 'insensitive' } },
              { email: { contains: query as string || '', mode: 'insensitive' } }
            ]
          }
        ]
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        isAlsoSpecialist: true,
        employeeType: {
          select: {
            name: true
          }
        },
        employeeServices: {
          include: {
            service: true
          }
        }
      },
      orderBy: [
        { firstName: 'asc' },
        { lastName: 'asc' }
      ],
      take: 10 // Limitez la 10 rezultate pentru performanță
    });
    
    res.json(employees);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

