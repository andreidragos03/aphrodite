import { Request, Response } from 'express';
import { getPrismaClient } from "../utils/prismaClient";
import { io, getIO } from "../index";

export const getBusiness = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const businessId = (req as any).businessId;

    const business = await prisma.business.findUnique({
      where: {
        id: businessId
      }
    });

    if (!business) {
      return res.status(404).json({ error: 'Business-ul nu a fost găsit' });
    }

    res.json(business);
  } catch (error) {
    res.status(500).json({ error: 'Eroare la obținerea business-ului' });
  }
};

export const getSubscriptionInfo = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const businessId = (req as any).businessId;

    const business = await prisma.business.findUnique({
      where: {
        id: businessId
      },
      include: {
        subscriptionType: true
      }
    });

    if (!business) {
      return res.status(404).json({ error: 'Business-ul nu a fost găsit' });
    }

    res.json({
      subscriptionTypeId: business.subscriptionTypeId,
      subscriptionTypeName: business.subscriptionType?.name || null,
      businessName: business.name
    });
  } catch (error) {
    res.status(500).json({ error: 'Eroare la obținerea informațiilor abonamentului' });
  }
};

export const getAllBusinesses = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    
    const businesses = await prisma.business.findMany({
      orderBy: {
        name: 'asc'
      }
    });


    res.json(businesses);
  } catch (error) {
    res.status(500).json({ error: 'Eroare la obținerea business-urilor' });
  }
};



export const updateBusiness = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const businessId = (req as any).businessId;
    const {
      name,
      logo,
      notificationTimeAppointment,
      notificationStockProduct,
      bronzeToSilver,
      silverToGold,
      goldToPremium,
      isVatPayer,
      // Setări notificări SMS
      smsConfirmationEnabled,
      smsUpdateEnabled,
      smsReminderEnabled,
      smsCompletionEnabled,
      smsCancellationEnabled,
      // Setări notificări Email
      emailConfirmationEnabled,
      emailUpdateEnabled,
      emailReminderEnabled,
      emailCompletionEnabled,
      emailCancellationEnabled
    } = req.body;


    // Validare input
    if (!Number.isInteger(notificationTimeAppointment) || notificationTimeAppointment < 0) {

      return res.status(400).json({ error: 'Timpul de notificare trebuie să fie un număr pozitiv' });
    }

    if (!Number.isInteger(notificationStockProduct) || notificationStockProduct < 0) {

      return res.status(400).json({ error: 'Pragul de stoc trebuie să fie un număr pozitiv' });
    }

    if (!Number.isInteger(bronzeToSilver) || bronzeToSilver < 0) {

      return res.status(400).json({ error: 'Pragul Bronze->Silver trebuie să fie un număr pozitiv' });
    }

    if (!Number.isInteger(silverToGold) || silverToGold < bronzeToSilver) {

      return res.status(400).json({ error: 'Pragul Silver->Gold trebuie să fie mai mare decât pragul Bronze->Silver' });
    }

    if (!Number.isInteger(goldToPremium) || goldToPremium < silverToGold) {

      return res.status(400).json({ error: 'Pragul Gold->Premium trebuie să fie mai mare decât pragul Silver->Gold' });
    }

    // Verificăm dacă business-ul există
    const existingBusiness = await prisma.business.findUnique({
      where: {
        id: businessId
      }
    });

    if (!existingBusiness) {

      return res.status(404).json({ error: 'Business-ul nu a fost găsit' });
    }

    // Salvăm vechile praguri pentru a le compara cu cele noi
    const oldStockThreshold = existingBusiness.notificationStockProduct;
    const oldNotificationTime = existingBusiness.notificationTimeAppointment;

    // Verificăm dacă numele nu este deja folosit de alt business
    if (name) {
      const duplicateBusiness = await prisma.business.findFirst({
        where: {
          AND: [
            { id: { not: businessId } },
            { name: name }
          ]
        }
      });

      if (duplicateBusiness) {
        return res.status(400).json({ error: 'Există deja alt business cu acest nume' });
      }
    }

    // Actualizăm business-ul
    const business = await prisma.business.update({
      where: {
        id: businessId
      },
      data: {
        ...(name && { name }),
        ...(logo !== undefined && { logo }),
        notificationTimeAppointment,
        notificationStockProduct,
        bronzeToSilver,
        silverToGold,
        goldToPremium,
        ...(isVatPayer !== undefined && { isVatPayer }),
        // Setări notificări SMS
        ...(smsConfirmationEnabled !== undefined && { smsConfirmationEnabled }),
        ...(smsUpdateEnabled !== undefined && { smsUpdateEnabled }),
        ...(smsReminderEnabled !== undefined && { smsReminderEnabled }),
        ...(smsCompletionEnabled !== undefined && { smsCompletionEnabled }),
        ...(smsCancellationEnabled !== undefined && { smsCancellationEnabled }),
        // Setări notificări Email
        ...(emailConfirmationEnabled !== undefined && { emailConfirmationEnabled }),
        ...(emailUpdateEnabled !== undefined && { emailUpdateEnabled }),
        ...(emailReminderEnabled !== undefined && { emailReminderEnabled }),
        ...(emailCompletionEnabled !== undefined && { emailCompletionEnabled }),
        ...(emailCancellationEnabled !== undefined && { emailCancellationEnabled })
      }
    });

    // Actualizează statusul clienților conform noilor praguri
    const updatedClientIds = await updateAllClientsStatus(prisma, businessId, bronzeToSilver, silverToGold, goldToPremium);
    
    // Notificare pentru actualizarea clienților în timp real dacă s-au făcut modificări
    if (io && updatedClientIds.length > 0) {
      io.emit('refreshData', { 
        type: 'clients', 
        action: 'update',
        businessId: businessId
      });
    }

    // Dacă pragul de stoc s-a modificat, actualizează notificările pentru produsele din acest business
    if (notificationStockProduct !== oldStockThreshold) {
      await updateBusinessProductNotifications(prisma, businessId, notificationStockProduct);
    }

    // Dacă timpul de notificare pentru programări s-a modificat, actualizează notificările pentru programările din acest business
    if (notificationTimeAppointment !== oldNotificationTime) {
      await updateBusinessAppointmentNotifications(prisma, businessId, notificationTimeAppointment);
    }


    res.json(business);
  } catch (error) {
    res.status(500).json({ error: 'Eroare la actualizarea business-ului' });
  }
};

// Funcție pentru actualizarea statusului clienților dintr-un business
const updateAllClientsStatus = async (prisma: any, businessId: number, bronzeToSilver: number, silverToGold: number, goldToPremium: number) => {
  try {
    // Obține clienții din acest business
    const clients = await prisma.client.findMany({
      where: {
        businessId: businessId
      }
    });
    
    // Obține tipurile de client
    const clientTypes = await prisma.clientType.findMany({
      orderBy: {
        id: 'asc'
      }
    });
    const bronzeId = clientTypes.find(type => type.name === 'Bronze')?.id || 1;
    const silverId = clientTypes.find(type => type.name === 'Silver')?.id || 2;
    const goldId = clientTypes.find(type => type.name === 'Gold')?.id || 3;
    const premiumId = clientTypes.find(type => type.name === 'Premium')?.id || 4;
    
    // Lista clienților actualizați pentru notificare
    const updatedClientIds: number[] = [];
    
    // Actualizează statusul fiecărui client în funcție de media lunară a încasărilor
    for (const client of clients) {
      let newClientTypeId = bronzeId;
      
      const monthlyAverage = parseFloat(client.monthlyAverageEarnings.toFixed(2));
      
      if (monthlyAverage >= goldToPremium) {
        newClientTypeId = premiumId;
      } else if (monthlyAverage >= silverToGold) {
        newClientTypeId = goldId;
      } else if (monthlyAverage >= bronzeToSilver) {
        newClientTypeId = silverId;
      }
      
      // Actualizează clientul doar dacă statusul s-a schimbat
      if (newClientTypeId !== client.clientTypeId) {
        await prisma.client.update({
          where: { id: client.id },
          data: { clientTypeId: newClientTypeId }
        });
        
        updatedClientIds.push(client.id);
      }
    }
    
    return updatedClientIds;
  } catch (error) {
    throw error;
  }
};

// Funcție pentru actualizarea notificărilor pentru produsele dintr-un business
// Set pentru a preveni procesările simultane
const processingBusinesses = new Set<number>();

const updateBusinessProductNotifications = async (prisma: any, businessId: number, newStockThreshold: number) => {
  // Dacă business-ul este deja în curs de procesare, ignorăm această cerere
  if (processingBusinesses.has(businessId)) {
    return;
  }
  
  processingBusinesses.add(businessId);
  
  try {
    // Obținem ID-ul tipului de notificare 'Stoc_Redus'
    const stockLowNotificationType = await prisma.notificationType.findFirst({
      where: {
        name: 'Stoc_Redus'
      }
    });

    if (!stockLowNotificationType) {
      return;
    }

    // Obținem toate produsele și locațiile din acest business
    const products = await prisma.product.findMany({
      where: {
        location: {
          businessId: businessId
        }
      },
      include: {
        location: true
      }
    });

    // Obținem toate locațiile unice
    const locationIds = [...new Set(products.map(p => p.locationId))];

    // Șterge toate notificările globale existente pentru stoc redus din acest business
    await prisma.notification.deleteMany({
      where: {
        notificationTypeId: stockLowNotificationType.id,
        productId: {
          in: products.map(product => product.id)
        },
        isGlobal: true
      }
    });

    // Creează o singură notificare globală pentru fiecare produs cu stoc scăzut
    for (const product of products) {
      if (product.stock <= newStockThreshold) {
        // Creăm o notificare globală pentru produs
        await prisma.notification.create({
          data: {
            notificationTypeId: stockLowNotificationType.id,
            description: `Produsul "${product.name}" are stoc redus (${product.stock} bucăți)`,
            productId: product.id,
            isGlobal: true
          }
        });
      }
    }

    // Emitem eveniment socket pentru toate locațiile afectate
    const io = getIO();
    if (io) {
      locationIds.forEach(locationId => {
        io.emit('refreshData', {
          type: 'notifications',
          locationId: locationId
        });
      });
    }

  } catch (error) {
    throw error;
  } finally {
    // Eliberăm lock-ul pentru acest business
    processingBusinesses.delete(businessId);
  }
};

// Funcție pentru actualizarea notificărilor pentru programările dintr-un business
const updateBusinessAppointmentNotifications = async (prisma: any, businessId: number, newNotificationTime: number) => {
  try {
    // Obținem tipul de notificare pentru programări
    const appointmentNotificationType = await prisma.notificationType.findFirst({
      where: {
        name: 'Programare'
      }
    });

    if (!appointmentNotificationType) {
      return;
    }

    // Obținem toate programările din acest business pentru a obține locațiile afectate
    const appointments = await prisma.appointment.findMany({
      where: {
        location: {
          businessId: businessId
        },
        statusId: 1 // Doar programări stabilite
      },
      include: {
        location: true
      }
    });

    // Obținem toate locațiile unice
    const locationIds = [...new Set(appointments.map(a => a.locationId))];

    // Șterge TOATE notificările existente pentru programări din acest business
    // Cron job-ul le va recrea conform noului timp de notificare
    await prisma.notification.deleteMany({
      where: {
        notificationTypeId: appointmentNotificationType.id,
        isGlobal: false,
        appointment: {
          location: {
            businessId: businessId
          }
        }
      }
    });

    // Emitem eveniment socket pentru toate locațiile afectate
    const io = getIO();
    if (io) {
      locationIds.forEach(locationId => {
        io.emit('refreshData', {
          type: 'notifications',
          locationId: locationId
        });
      });
    }

    // Rulăm imediat cron job-ul pentru a recrea notificările cu noul prag
    const { checkUpcomingAppointments } = require('./notificationController');
    await checkUpcomingAppointments();

  } catch (error) {
    throw error;
  }
}; 
