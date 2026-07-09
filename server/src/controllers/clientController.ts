import { Request, Response } from "express";
import { getPrismaClient, getBusinessId } from "../utils/prismaClient";
import { io } from "../index";

export const getClientTypes = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const clientTypes = await prisma.clientType.findMany({
      orderBy: {
        id: 'asc'
      }
    });
    

    res.json(clientTypes);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getClients = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    // Obținem clienții filtrati pe businessId
    const clients = await prisma.client.findMany({
      where: {
        businessId: businessId  // Filtrare pe businessId
      },
      include: {
        earnings: {
          select: {
            totalPrice: true,
            date: true
          }
        },
        clientType: true
      },
      orderBy: {
        id: 'asc',
      },
    });
    
    // Obține business-ul pentru parametrii de upgrade
    const business = await prisma.business.findUnique({
      where: { id: businessId }
    });
    
    if (!business) {
      return res.status(404).json({ message: "Business-ul nu a fost găsit" });
    }
    
    // Obține tipurile de clienți
    const clientTypes = await prisma.clientType.findMany();
    const silverTypeId = clientTypes.find(type => type.name === 'Silver')?.id;
    const goldTypeId = clientTypes.find(type => type.name === 'Gold')?.id;
    const premiumTypeId = clientTypes.find(type => type.name === 'Premium')?.id;

    // Calculează media lunară a încasărilor pentru fiecare client
    for (const client of clients) {
      // Calculează media lunară a încasărilor
      const earningsGroupedByMonth = new Map<string, number>();
      client.earnings.forEach(earning => {
        if (earning.date) {
          const earningDate = new Date(earning.date);
          const monthKey = `${earningDate.getFullYear()}-${earningDate.getMonth() + 1}`;
          earningsGroupedByMonth.set(monthKey, (earningsGroupedByMonth.get(monthKey) || 0) + Number(earning.totalPrice));
        }
      });
      
      const monthlyAverage = earningsGroupedByMonth.size > 0 
        ? parseFloat((Array.from(earningsGroupedByMonth.values()).reduce((sum, value) => sum + value, 0) / earningsGroupedByMonth.size).toFixed(2))
        : 0;
      const formattedMonthlyAverage = parseFloat(monthlyAverage.toFixed(2));
      const formattedDbMonthlyAverage = parseFloat(client.monthlyAverageEarnings.toFixed(2));
      
      let clientUpdated = false;
      let clientTypeUpdated = false;
      
      // Actualizează media dacă nu coincide cu cea din baza de date
      if (formattedMonthlyAverage !== formattedDbMonthlyAverage) {
        await prisma.client.update({
          where: { 
            id: client.id
          },
          data: { 
            monthlyAverageEarnings: monthlyAverage
          }
        });
        clientUpdated = true;
      }
      
      // Verificăm dacă trebuie actualizat tipul clientului în funcție de media lunară
      let newClientTypeId = client.clientTypeId;
      
      if (monthlyAverage >= business.goldToPremium && premiumTypeId) {
        newClientTypeId = premiumTypeId;
      } else if (monthlyAverage >= business.silverToGold && goldTypeId) {
        newClientTypeId = goldTypeId;
      } else if (monthlyAverage >= business.bronzeToSilver && silverTypeId) {
        newClientTypeId = silverTypeId;
      }
      
      // Dacă statusul s-a schimbat, actualizează clientul
      if (newClientTypeId !== client.clientTypeId) {
        await prisma.client.update({
          where: { 
            id: client.id
          },
          data: {
            clientTypeId: newClientTypeId
          }
        });
        clientTypeUpdated = true;
      }
      
      // Actualizează valorile în client dacă s-au modificat
      if (clientUpdated || clientTypeUpdated) {
        client.monthlyAverageEarnings = monthlyAverage;
        if (clientTypeUpdated) {
          client.clientType = clientTypes.find(type => type.id === newClientTypeId)!;
        }
      }
    }

    res.json(clients);
  } catch (error) {
    console.error('Eroare la căutarea clientului:', error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getClientById = async (req: Request, res: Response) => {
  const { id } = req.params;
  
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    // Verificăm că id-ul există și este valid
    if (!id || isNaN(Number(id))) {
      return res.status(400).json({ message: "ID invalid" });
    }
    
    const client = await prisma.client.findFirst({
      where: { 
        id: Number(id),
        businessId: businessId  // Filtrare pe businessId
      },
      include: {
        clientType: true,
        earnings: {
          include: {
            earningType: true,
            employee: true
          },
          orderBy: {
            date: 'desc'
          }
        }
      }
    });
    
    if (!client) {

      return res.status(404).json({ message: "Client not found" });
    }
    

    res.json(client);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const addClient = async (req: Request, res: Response) => {
  const { firstName, lastName, phone, email, clientTypeId } = req.body;

  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    // Verificăm că toate câmpurile obligatorii sunt prezente
    if (!firstName || !lastName || !phone || !email) {
      return res.status(400).json({ 
        message: "Toate câmpurile sunt obligatorii: firstName, lastName, phone, email" 
      });
    }
    
    // Verificăm dacă există deja un client cu același email
    const existingClientWithEmail = await prisma.client.findFirst({
      where: { 
        email,
        businessId: businessId  // Filtrare pe businessId
      }
    });

    if (existingClientWithEmail) {

      return res.status(400).json({ 
        message: "Există deja un client cu acest email!",
        field: "email"
      });
    }

    // Verificăm dacă există deja un client cu același telefon
    const existingClientWithPhone = await prisma.client.findFirst({
      where: { 
        phone,
        businessId: businessId  // Filtrare pe businessId
      }
    });

    if (existingClientWithPhone) {

      return res.status(400).json({ 
        message: "Există deja un client cu acest telefon!",
        field: "phone"
      });
    }

    // Creează clientul cu businessId setat
    const newClient = await prisma.client.create({
      data: {
        firstName,
        lastName,
        phone,
        email,
        clientTypeId: clientTypeId || 1,
        businessId: businessId  // Setează businessId din request
      },
      include: {
        clientType: true
      }
    });

    // Obținem business-ul pentru emiterea evenimentului
    const business = await prisma.business.findUnique({
      where: { id: businessId }
    });

    // Emitem evenimentul pentru actualizarea datelor în timp real
    if (io) {
      io.emit('dataChange', { 
        type: 'clients', 
        action: 'create',
        businessId: businessId
      });
    }

    res.status(201).json(newClient);
  } catch (error) {
    console.error('Eroare la crearea clientului:', error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const updateClient = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { firstName, lastName, phone, email, clientTypeId } = req.body;

  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    // Verificăm că id-ul există și este valid
    if (!id || isNaN(Number(id))) {
      return res.status(400).json({ message: "ID invalid" });
    }
    
    // Verificăm că clientul există în acest business
    const existingClient = await prisma.client.findFirst({
      where: {
        id: Number(id),
        businessId: businessId  // Filtrare pe businessId
      }
    });
    
    if (!existingClient) {
      return res.status(404).json({ message: "Client not found in this business" });
    }
    
    // Verificăm dacă există alt client cu același email (excluzând clientul curent)
    const duplicateClientWithEmail = await prisma.client.findFirst({
      where: { 
        email,
        id: { not: Number(id) },
        businessId: businessId  // Filtrare pe businessId
      }
    });

    if (duplicateClientWithEmail) {

      return res.status(400).json({ 
        message: "Există deja alt client cu acest email!",
        field: "email"
      });
    }

    // Verificăm dacă există alt client cu același telefon (excluzând clientul curent)
    const duplicateClientWithPhone = await prisma.client.findFirst({
      where: { 
        phone,
        id: { not: Number(id) },
        businessId: businessId  // Filtrare pe businessId
      }
    });

    if (duplicateClientWithPhone) {

      return res.status(400).json({ 
        message: "Există deja alt client cu acest telefon!",
        field: "phone"
      });
    }

    // Actualizează clientul
    const updatedClient = await prisma.client.update({
      where: { 
        id: Number(id)
      },
      data: {
        firstName,
        lastName,
        phone,
        email,
        clientTypeId: clientTypeId || existingClient.clientTypeId
      },
      include: {
        clientType: true
      }
    });

    // Obținem business-ul pentru emiterea evenimentului
    const business = await prisma.business.findUnique({
      where: { id: businessId }
    });

    // Emitem evenimentul pentru actualizarea datelor în timp real
    if (io) {
      io.emit('dataChange', { 
        type: 'clients', 
        action: 'update',
        businessId: businessId
      });
    }

    res.json(updatedClient);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const deleteClient = async (req: Request, res: Response) => {
  const { id } = req.params;
  
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    // Verificăm că id-ul există și este valid
    if (!id || isNaN(Number(id))) {
      return res.status(400).json({ message: "ID invalid" });
    }
    
    // Verificăm că clientul există în acest business
    const client = await prisma.client.findFirst({
      where: {
        id: Number(id),
        businessId: businessId  // Filtrare pe businessId
      }
    });
    
    if (!client) {
      return res.status(404).json({ message: "Client not found in this business" });
    }
    
    // Verificăm dacă clientul are programări
    const appointmentsCount = await prisma.appointment.count({
      where: {
        clientId: Number(id)
      }
    });
    
    if (appointmentsCount > 0) {

      return res.status(400).json({ 
        message: "Nu puteți șterge acest client deoarece are programări asociate!" 
      });
    }
    
    // Verificăm dacă clientul are încasări
    const earningsCount = await prisma.earning.count({
      where: {
        clientId: Number(id)
      }
    });
    
    if (earningsCount > 0) {

      return res.status(400).json({ 
        message: "Nu puteți șterge acest client deoarece are încasări asociate!" 
      });
    }
    
    await prisma.client.delete({ 
      where: { 
        id: Number(id)
      } 
    });
    

    // Emitem evenimentul pentru actualizarea datelor în timp real
    if (io) {
      io.emit('dataChange', { 
        type: 'clients', 
        action: 'delete',
        businessId: businessId
      });
    }

    res.json({ message: "Client deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const findClient = async (req: Request, res: Response) => {
  const { query } = req.body;
  
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    if (!query || typeof query !== 'string') {
      console.error('Query parameter lipsă sau invalid:', query);
      return res.status(400).json({ message: "Query parameter is required" });
    }
    
    const clients = await prisma.client.findMany({
      where: {
        businessId: businessId,  // Filtrare pe businessId
        OR: [
          {
            firstName: {
              contains: query,
              mode: 'insensitive'
            }
          },
          {
            lastName: {
              contains: query,
              mode: 'insensitive'
            }
          },
          {
            phone: {
              contains: query,
              mode: 'insensitive'
            }
          },
          {
            email: {
              contains: query,
              mode: 'insensitive'
            }
          }
        ]
      },
      include: {
        clientType: true
      },
      orderBy: {
        firstName: 'asc'
      },
      take: 10
    });

    res.json(clients);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};
