import { Request, Response } from "express";
import { getPrismaClient, getBusinessId } from "../utils/prismaClient";
import { checkUpcomingAppointments, checkAndUpdateStockNotifications } from "./notificationController";
import { syncAppointmentsAfterChange } from "./googleCalendarController";
import { 
  sendAppointmentConfirmationEmail, 
  sendAppointmentUpdateEmail,
  sendAppointmentCancellationEmail,
  sendAppointmentCompletionEmail
} from "../utils/smsEmailService";
import {
  sendAppointmentConfirmationSMS,
  sendAppointmentUpdateSMS,
  sendAppointmentCancellationSMS,
  sendAppointmentCompletionSMS
} from "../utils/smsEmailService";
import {
  shouldSendConfirmationEmail,
  shouldSendConfirmationSMS,
  shouldSendUpdateEmail,
  shouldSendUpdateSMS,
  shouldSendCompletionEmail,
  shouldSendCompletionSMS,
  shouldSendCancellationEmail,
  shouldSendCancellationSMS
} from "../utils/smsEmailService";

export const getAppointmentStatuses = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const appointmentStatuses = await prisma.appointmentStatus.findMany({
      orderBy: {
        id: 'asc'
      }
    });


    res.json(appointmentStatuses);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getAppointments = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const { locationId } = req.query;
    
    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    const appointments = await prisma.appointment.findMany({
      where: {
        locationId: parseInt(locationId as string)  // Filtrare pe locationId
      },
      include: {
        employee: true,
        client: {
          include: {
            clientType: true
          }
        },
        status: true,
        appointmentServices: {
          include: {
            service: {
              include: {
                serviceProducts: {
                  include: {
                    product: true
                  }
                }
              }
            },
          },
        },
      },
      orderBy: {
        id: 'asc',
      },
    });

    res.json(appointments);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getAppointmentById = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { locationId } = req.query;
  
  try {
    const prisma = getPrismaClient(req);
    
    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    const appointment = await prisma.appointment.findFirst({
      where: { 
        id: Number(id),
        locationId: parseInt(locationId as string)  // Filtrare pe locationId
      },
      include: {
        client: {
          include: {
            clientType: true
          }
        },
        employee: true,
        status: true,
        appointmentServices: {
          include: {
            service: {
              include: {
                serviceProducts: {
                  include: {
                    product: true
                  }
                }
              }
            }
          },
        },
      },
    });
    
    if (!appointment) {

      return res.status(404).json({ message: "Appointment not found" });
    }
    

    res.json(appointment);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const addAppointment = async (req: Request, res: Response) => {
  const { date, clientId, employeeId, appointmentServices, locationId } = req.body;

  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    // Verificăm că clientul aparține acestui business
    const client = await prisma.client.findFirst({
      where: { 
        id: clientId,
        businessId: businessId
      }
    });
    
    const employee = await prisma.employee.findFirst({
      where: { 
        id: employeeId,
        OR: [
          { locationId: locationId }, // Angajați normali din locația specifică
          { locationId: null }        // Administratori fără locație specifică
        ]
      }
    });
    
    if (!client) {
      return res.status(404).json({ message: "Client not found in this business" });
    }
    
    if (!employee) {
      return res.status(404).json({ message: "Employee not found in this location" });
    }
    
    const serviceIds = appointmentServices.map((service: { serviceId: number }) => service.serviceId);
    
    // Verificăm că serviciile aparțin acestui business
    const selectedServices = await prisma.service.findMany({
      where: {
        id: { in: serviceIds },
        location: { businessId: businessId }  // Filtrare pe businessId prin relația cu location
      },
      select: {
        id: true,
        price: true,
        duration: true,
        name: true
      }
    });
    
    if (selectedServices.length !== serviceIds.length) {

      return res.status(404).json({ message: "One or more services not found in this business" });
    }

    const price = selectedServices.reduce((acc, service) => acc + (service.price || 0), 0);
    const duration = selectedServices.reduce((acc, service) => acc + (service.duration || 0), 0);

    // Verificăm conflictele pentru angajat și client
    const startDate = new Date(date);
    const endDate = new Date(startDate.getTime() + duration * 60000);

    // Curățăm lock-urile expirate înainte de verificare
    await prisma.temporarySlotLock.deleteMany({
      where: {
        locationId: locationId,
        expiresAt: {
          lt: new Date()
        }
      }
    });

    // Verificăm dacă angajatul este ocupat în intervalul specificat
    const busyEmployeeAppointments = await prisma.appointment.findMany({
      where: {
        location: { businessId: businessId },  // Filtrare pe businessId prin relația cu location
        employeeId: Number(employeeId),
        date: {
          gte: startDate,
          lt: endDate
        },
        statusId: {
          in: [1, 4] // Stabilită și În desfășurare
        }
      }
    });

    if (busyEmployeeAppointments.length > 0) {

      return res.status(409).json({ 
        message: "Angajatul este deja ocupat în acest interval orar!",
        type: "employee_conflict"
      });
    }

    // Verificăm dacă există lock-uri active pentru acest slot (de la alți utilizatori)
    const { sessionId } = req.body;
    if (sessionId) {
      const existingLocks = await prisma.temporarySlotLock.findMany({
        where: {
          employeeId: Number(employeeId),
          locationId: locationId,
          sessionId: {
            not: sessionId // Excludem lock-urile proprii
          },
          expiresAt: {
            gte: new Date() // Lock-uri care nu au expirat
          }
        }
      });

      // Verificăm suprapunerea cu lock-urile active
      const hasLockConflict = existingLocks.some((lock: any) => {
        const lockStart = new Date(lock.date);
        const lockEnd = new Date(lockStart.getTime() + lock.duration * 60000);
        
        return startDate < lockEnd && endDate > lockStart;
      });

      if (hasLockConflict) {
        return res.status(409).json({ 
          message: "Acest slot este rezervat temporar de un alt utilizator!",
          type: "slot_locked"
        });
      }
    }

    // Verificăm dacă clientul are deja o programare în intervalul specificat
    const busyClientAppointments = await prisma.appointment.findMany({
      where: {
        location: { businessId: businessId },  // Filtrare pe businessId prin relația cu location
        clientId: Number(clientId),
        date: {
          gte: startDate,
          lt: endDate
        },
        statusId: {
          in: [1, 4] // Stabilită și În desfășurare
        }
      }
    });

    if (busyClientAppointments.length > 0) {

      return res.status(409).json({ 
        message: "Clientul are deja o programare în acest interval orar!",
        type: "client_conflict"
      });
    }

    const newAppointment = await prisma.appointment.create({
      data: {
        date,
        price,
        duration,
        clientId: Number(clientId),
        employeeId: Number(employeeId),
        locationId: locationId,  // Setează locationId din request
        appointmentServices: {
          create: appointmentServices.map((service: { serviceId: number }) => ({
            service: { connect: { id: service.serviceId } }
          }))
        }
      },
      include: {
        appointmentServices: {
          include: {
            service: true
          }
        },
        client: true,
        employee: true
      }
    });

    // Eliberăm lock-ul după ce programarea a fost creată cu succes
    if (sessionId) {
      await prisma.temporarySlotLock.deleteMany({
        where: {
          sessionId: sessionId,
          locationId: locationId
        }
      });
    }

    // Obținem business-ul pentru email
    const business = await prisma.business.findUnique({
      where: { id: businessId }
    });
    

    await checkUpcomingAppointments();
    
    // Trimite răspunsul înainte de sincronizare și email
    res.status(201).json(newAppointment);
    
    // Operațiuni în fundal (sincronizare și email)
    setTimeout(async () => {
      try {
        // Sincronizare Google Calendar
        await syncAppointmentsAfterChange(req);
        
        // Trimitere email de confirmare (dacă este activată în setări)
        if (newAppointment.client.email && business && await shouldSendConfirmationEmail(businessId)) {
          const serviceNames = selectedServices.map(service => service.name).join(', ');
          
          await sendAppointmentConfirmationEmail({
            clientEmail: newAppointment.client.email,
            clientName: `${newAppointment.client.firstName} ${newAppointment.client.lastName}`,
            appointmentDate: new Date(newAppointment.date),
            serviceName: serviceNames,
            employeeName: `${newAppointment.employee.firstName} ${newAppointment.employee.lastName}`,
            price: newAppointment.price,
            duration: newAppointment.duration,
            businessName: business?.name || undefined,
            businessId: businessId,
            locationId: newAppointment.locationId
          });
        }

        // Trimitere SMS de confirmare (dacă este activată în setări)
        if (newAppointment.client.phone && business && await shouldSendConfirmationSMS(businessId)) {
          const serviceNames = selectedServices.map(service => service.name).join(', ');
          
          await sendAppointmentConfirmationSMS({
            clientPhone: newAppointment.client.phone,
            clientName: `${newAppointment.client.firstName} ${newAppointment.client.lastName}`,
            appointmentDate: new Date(newAppointment.date),
            serviceName: serviceNames,
            employeeName: `${newAppointment.employee.firstName} ${newAppointment.employee.lastName}`,
            price: newAppointment.price,
            duration: newAppointment.duration,
            businessName: business?.name || undefined,
            businessId: businessId,
            locationId: newAppointment.locationId
          });
        }
      } catch (err) {
        // Error handled silently
      }
    }, 100);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const updateAppointment = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { date, clientId, employeeId, appointmentServices, locationId } = req.body;

  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    // Verificăm că programarea există în această locație
    const existingAppointment = await prisma.appointment.findFirst({
      where: {
        id: Number(id),
        locationId: locationId
      }
    });
    
    if (!existingAppointment) {
      return res.status(404).json({ message: "Appointment not found in this location" });
    }
    
    // Verificăm că clientul aparține acestui business
    const client = await prisma.client.findFirst({
      where: { 
        id: clientId,
        businessId: businessId
      }
    });
    
    const employee = await prisma.employee.findFirst({
      where: { 
        id: employeeId,
        location: { businessId: businessId }  // Filtrare pe businessId prin relația cu location
      }
    });
    
    if (!client) {

      return res.status(404).json({ message: "Client not found in this business" });
    }
    
    if (!employee) {

      return res.status(404).json({ message: "Employee not found in this business" });
    }
    
    // Obținem tipul de notificare pentru programări
    const notificationTypes = await prisma.notificationType.findMany();
    const appointmentTypeId = notificationTypes.find(type => type.name === 'Programare')?.id;
    
    if (!appointmentTypeId) {

      return res.status(500).json({ message: "Nu s-a găsit tipul de notificare 'Programare'" });
    }
    
    // Ștergem notificările existente pentru această programare
    await prisma.notification.deleteMany({
      where: { 
        appointmentId: Number(id),
        notificationTypeId: appointmentTypeId
      }
    });

    const serviceIds = appointmentServices.map((service: { serviceId: number }) => service.serviceId);
    
    // Verificăm că serviciile aparțin acestui business
    const selectedServices = await prisma.service.findMany({
      where: {
        id: { in: serviceIds },
        location: { businessId: businessId }  // Filtrare pe businessId prin relația cu location
      },
      select: {
        id: true,
        price: true,
        duration: true,
        name: true
      }
    });
    
    if (selectedServices.length !== serviceIds.length) {

      return res.status(404).json({ message: "One or more services not found in this business" });
    }

    const price = selectedServices.reduce((acc, service) => acc + (service.price || 0), 0);
    const duration = selectedServices.reduce((acc, service) => acc + (service.duration || 0), 0);

    // Verificăm conflictele pentru angajat și client (excluzând programarea curentă)
    const startDate = new Date(date);
    const endDate = new Date(startDate.getTime() + duration * 60000);

    // Curățăm lock-urile expirate înainte de verificare
    await prisma.temporarySlotLock.deleteMany({
      where: {
        locationId: locationId,
        expiresAt: {
          lt: new Date()
        }
      }
    });

    // Verificăm dacă angajatul este ocupat în intervalul specificat (excluzând programarea curentă)
    const busyEmployeeAppointments = await prisma.appointment.findMany({
      where: {
        location: { businessId: businessId },  // Filtrare pe businessId prin relația cu location
        employeeId: Number(employeeId),
        id: { not: Number(id) }, // Excluzând programarea curentă
        date: {
          gte: startDate,
          lt: endDate
        },
        statusId: {
          in: [1, 4] // Stabilită și În desfășurare
        }
      }
    });

    if (busyEmployeeAppointments.length > 0) {

      return res.status(409).json({ 
        message: "Angajatul este deja ocupat în acest interval orar!",
        type: "employee_conflict"
      });
    }

    // Verificăm dacă există lock-uri active pentru acest slot (de la alți utilizatori)
    const { sessionId } = req.body;
    if (sessionId) {
      const existingLocks = await prisma.temporarySlotLock.findMany({
        where: {
          employeeId: Number(employeeId),
          locationId: locationId,
          sessionId: {
            not: sessionId // Excludem lock-urile proprii
          },
          expiresAt: {
            gte: new Date() // Lock-uri care nu au expirat
          }
        }
      });

      // Verificăm suprapunerea cu lock-urile active
      const hasLockConflict = existingLocks.some((lock: any) => {
        const lockStart = new Date(lock.date);
        const lockEnd = new Date(lockStart.getTime() + lock.duration * 60000);
        
        return startDate < lockEnd && endDate > lockStart;
      });

      if (hasLockConflict) {
        return res.status(409).json({ 
          message: "Acest slot este rezervat temporar de un alt utilizator!",
          type: "slot_locked"
        });
      }
    }

    // Verificăm dacă clientul are deja o programare în intervalul specificat (excluzând programarea curentă)
    const busyClientAppointments = await prisma.appointment.findMany({
      where: {
        location: { businessId: businessId },  // Filtrare pe businessId prin relația cu location
        clientId: Number(clientId),
        id: { not: Number(id) }, // Excluzând programarea curentă
        date: {
          gte: startDate,
          lt: endDate
        },
        statusId: {
          in: [1, 4] // Stabilită și În desfășurare
        }
      }
    });

    if (busyClientAppointments.length > 0) {

      return res.status(409).json({ 
        message: "Clientul are deja o programare în acest interval orar!",
        type: "client_conflict"
      });
    }

    // Ștergem relațiile existente cu serviciile
    await prisma.appointmentServices.deleteMany({
      where: { appointmentId: Number(id) }
    });

    const updatedAppointment = await prisma.appointment.update({
      where: { 
        id: Number(id)
      },
      data: {
        date,
        price,
        duration,
        clientId: Number(clientId),
        employeeId: Number(employeeId),
        appointmentServices: {
          create: appointmentServices.map((service: { serviceId: number }) => ({
            service: { connect: { id: service.serviceId } }
          }))
        }
      },
      include: {
        appointmentServices: {
          include: {
            service: true
          }
        },
        client: true,
        employee: true
      }
    });

    // Eliberăm lock-ul după ce programarea a fost actualizată cu succes
    if (sessionId) {
      await prisma.temporarySlotLock.deleteMany({
        where: {
          sessionId: sessionId,
          locationId: locationId
        }
      });
    }

    // Obținem business-ul pentru email
    const business = await prisma.business.findUnique({
      where: { id: businessId }
    });


    await checkUpcomingAppointments();
    
    // Trimite răspunsul înainte de sincronizare și email
    res.json(updatedAppointment);
    
    // Operațiuni în fundal (sincronizare și email)
    setTimeout(async () => {
      try {
        // Sincronizare Google Calendar
        await syncAppointmentsAfterChange(req);
        
        // Trimitere email de actualizare (dacă este activată în setări)
        if (updatedAppointment.client.email && business && await shouldSendUpdateEmail(businessId)) {
          const serviceNames = selectedServices.map(service => service.name).join(', ');
          
          await sendAppointmentUpdateEmail({
            clientEmail: updatedAppointment.client.email,
            clientName: `${updatedAppointment.client.firstName} ${updatedAppointment.client.lastName}`,
            appointmentDate: new Date(updatedAppointment.date),
            serviceName: serviceNames,
            employeeName: `${updatedAppointment.employee.firstName} ${updatedAppointment.employee.lastName}`,
            price: updatedAppointment.price,
            duration: updatedAppointment.duration,
            businessName: business?.name || undefined,
            businessId: businessId,
            locationId: updatedAppointment.locationId
          });
        }

        // Trimitere SMS de actualizare (dacă este activată în setări)
        if (updatedAppointment.client.phone && business && await shouldSendUpdateSMS(businessId)) {
          const serviceNames = selectedServices.map(service => service.name).join(', ');
          
          await sendAppointmentUpdateSMS({
            clientPhone: updatedAppointment.client.phone,
            clientName: `${updatedAppointment.client.firstName} ${updatedAppointment.client.lastName}`,
            appointmentDate: new Date(updatedAppointment.date),
            serviceName: serviceNames,
            employeeName: `${updatedAppointment.employee.firstName} ${updatedAppointment.employee.lastName}`,
            price: updatedAppointment.price,
            duration: updatedAppointment.duration,
            businessName: business?.name || undefined,
            businessId: businessId,
            locationId: updatedAppointment.locationId
          });
        }
      } catch (err) {
        // Error handled silently
      }
    }, 100);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const deleteAppointment = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { locationId } = req.query;
  
  try {
    const prisma = getPrismaClient(req);
    
    // Verificăm dacă locationId este în query sau body
    const locationIdValue = locationId || req.body?.locationId;
    
    if (!locationIdValue) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    // Verificăm că programarea există în această locație
    const appointment = await prisma.appointment.findFirst({
      where: {
        id: Number(id),
        locationId: parseInt(locationIdValue as string)
      }
    });
    
    if (!appointment) {
      return res.status(404).json({ message: "Appointment not found in this location" });
    }
    
    // Șterge toate notificările pentru această programare
    await prisma.notification.deleteMany({
      where: { 
        appointmentId: Number(id)
      }
    });
    
    await prisma.appointment.delete({ 
      where: { 
        id: Number(id)
      } 
    });
    

    await syncAppointmentsAfterChange(req);
    res.json({ message: "Appointment deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const finishAppointment = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { earningData, additionalProducts } = req.body;

  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    // Verificăm că programarea există în acest business
    const appointment = await prisma.appointment.findFirst({
      where: {
        id: Number(id),
        location: { businessId: businessId }  // Filtrare pe businessId prin relația cu location
      },
      include: {
        client: true,
        employee: true,
        appointmentServices: {
          include: {
            service: {
              include: {
                serviceProducts: {
                  include: {
                    product: true
                  }
                }
              }
            }
          }
        }
      }
    });
    
    if (!appointment) {

      return res.status(404).json({ message: "Appointment not found in this business" });
    }

    // Obținem statusul "Finalizată"
    const completedStatus = await prisma.appointmentStatus.findFirst({
      where: { name: "Finalizată" }
    });

    if (!completedStatus) {

      return res.status(500).json({ message: "Status 'Finalizată' nu a fost găsit" });
    }

    // Șterge toate notificările pentru această programare
    await prisma.notification.deleteMany({
      where: { 
        appointmentId: Number(id)
      }
    });

    // Actualizăm statusul programării
    const updatedAppointment = await prisma.appointment.update({
      where: { 
        id: Number(id)
      },
      data: {
        statusId: completedStatus.id
      },
      include: {
        client: true,
        employee: true,
        appointmentServices: {
          include: {
            service: {
              include: {
                serviceProducts: {
                  include: {
                    product: true
                  }
                }
              }
            }
          }
        }
      }
    });

    // Dacă avem date de plată, creăm o plată
    let earning: any = null;
    if (earningData) {
      const { totalPrice, cash, card, discount, fullDescription, servicesSection, productsSection } = earningData;

      earning = await prisma.earning.create({
        data: {
          clientId: appointment.clientId,
          employeeId: appointment.employeeId,
          locationId: appointment.locationId,  // Setează locationId direct
          totalPrice,
          cash,
          card,
          discount,
          servicesSection: servicesSection ? JSON.stringify(servicesSection) : null,
          productsSection: productsSection ? JSON.stringify(productsSection) : null
        }
      });
    }

    // Obține clientul pentru recalcularea mediei
    const updatedClient = await prisma.client.findUnique({
      where: { id: appointment.clientId }
    });

    // Recalculează media lunară pentru client
    const clientEarnings = await prisma.earning.findMany({
      where: { clientId: appointment.clientId }
    });

    const earningsGroupedByMonth = new Map<string, number>();
    clientEarnings.forEach(earning => {
      if (earning.date) {
        const earningDate = new Date(earning.date);
        const monthKey = `${earningDate.getFullYear()}-${earningDate.getMonth() + 1}`;
        earningsGroupedByMonth.set(monthKey, (earningsGroupedByMonth.get(monthKey) || 0) + Number(earning.totalPrice));
      }
    });

    const monthlyAverage = earningsGroupedByMonth.size > 0 
      ? parseFloat((Array.from(earningsGroupedByMonth.values()).reduce((sum, value) => sum + value, 0) / earningsGroupedByMonth.size).toFixed(2))
      : 0;

    // Actualizează media lunară în baza de date
    await prisma.client.update({
      where: { id: appointment.clientId },
      data: { monthlyAverageEarnings: monthlyAverage }
    });

    // Obține business-ul pentru pragurile de upgrade
    const business = await prisma.business.findUnique({
      where: { id: businessId }
    });

    // Obține tipurile de clienți
    const clientTypes = await prisma.clientType.findMany();
    const bronzeTypeId = clientTypes.find(type => type.name === 'Bronze')?.id;
    const silverTypeId = clientTypes.find(type => type.name === 'Silver')?.id;
    const goldTypeId = clientTypes.find(type => type.name === 'Gold')?.id;
    const premiumTypeId = clientTypes.find(type => type.name === 'Premium')?.id;

    if (business) {
      // Verifică și actualizează statusul clientului în funcție de media lunară
      let newClientTypeId = updatedClient.clientTypeId;

      if (monthlyAverage >= business.goldToPremium && premiumTypeId) {
        newClientTypeId = premiumTypeId;
      } else if (monthlyAverage >= business.silverToGold && goldTypeId) {
        newClientTypeId = goldTypeId;
      } else if (monthlyAverage >= business.bronzeToSilver && silverTypeId) {
        newClientTypeId = silverTypeId;
      }

      // Dacă statusul s-a schimbat, actualizează clientul
      if (newClientTypeId !== updatedClient.clientTypeId) {
        await prisma.client.update({
          where: { 
            id: appointment.clientId
          },
          data: {
            clientTypeId: newClientTypeId
          }
        });
      }
    }

    // Actualizează stocul produselor folosite din servicii
    const serviceProducts = updatedAppointment.appointmentServices.flatMap(
      appointmentService => appointmentService.service.serviceProducts.map(sp => sp.product)
    );

    for (const product of serviceProducts) {
      if (product.stock > 0) {
        await prisma.product.update({
          where: { 
            id: product.id
          },
          data: {
            stock: {
              decrement: 1
            }
          }
        });
        
        // Verificăm și actualizăm notificările de stoc după consum
        await checkAndUpdateStockNotifications(req, product.id, product.locationId);
      }
    }

    // Actualizează stocul produselor suplimentare
    if (additionalProducts && additionalProducts.length > 0) {
      for (const additionalProduct of additionalProducts) {
        const { productId, quantity } = additionalProduct;
        
        if (quantity > 0) {
          await prisma.product.update({
            where: { 
              id: productId
            },
            data: {
              stock: {
                decrement: quantity
              }
            }
          });
          
          // Verificăm și actualizăm notificările de stoc după consum
          await checkAndUpdateStockNotifications(req, productId, appointment.locationId);
        }
      }
    }

    // Business-ul este deja obținut mai sus pentru pragurile de upgrade

    await syncAppointmentsAfterChange(req);

    // Trimite răspunsul înainte de email
    res.json({ 
      appointment: updatedAppointment, 
      earning,
      message: "Appointment completed successfully" 
    });

    // Trimitere email de finalizare în fundal
    setTimeout(async () => {
      try {
        if (updatedAppointment.client.email && business && await shouldSendCompletionEmail(businessId)) {
          const serviceNames = updatedAppointment.appointmentServices
            .map(as => as.service.name)
            .join(', ');
          
          await sendAppointmentCompletionEmail({
            clientEmail: updatedAppointment.client.email,
            clientName: `${updatedAppointment.client.firstName} ${updatedAppointment.client.lastName}`,
            appointmentDate: new Date(updatedAppointment.date),
            serviceName: serviceNames,
            employeeName: `${updatedAppointment.employee.firstName} ${updatedAppointment.employee.lastName}`,
            price: updatedAppointment.price,
            duration: updatedAppointment.duration,
            businessName: business?.name || undefined,
            businessId: businessId,
            locationId: updatedAppointment.locationId
          });
        }

        // Trimitere SMS de finalizare (doar pentru Professional și Premium)
        if (updatedAppointment.client.phone && business && await shouldSendCompletionSMS(businessId)) {
          const serviceNames = updatedAppointment.appointmentServices
            .map(as => as.service.name)
            .join(', ');
          
          await sendAppointmentCompletionSMS({
            clientPhone: updatedAppointment.client.phone,
            clientName: `${updatedAppointment.client.firstName} ${updatedAppointment.client.lastName}`,
            appointmentDate: new Date(updatedAppointment.date),
            serviceName: serviceNames,
            employeeName: `${updatedAppointment.employee.firstName} ${updatedAppointment.employee.lastName}`,
            price: updatedAppointment.price,
            duration: updatedAppointment.duration,
            businessName: business?.name || undefined,
            businessId: businessId,
            locationId: updatedAppointment.locationId
          });
        }
      } catch (err) {
        // Error handled silently
      }
    }, 100);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const cancelAppointment = async (req: Request, res: Response) => {
  const { id } = req.params;

  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    // Verificăm că programarea există în acest business
    const appointment = await prisma.appointment.findFirst({
      where: {
        id: Number(id),
        location: { businessId: businessId }  // Filtrare pe businessId prin relația cu location
      },
      include: {
        client: true,
        employee: true,
        appointmentServices: {
          include: {
            service: true
          }
        }
      }
    });
    
    if (!appointment) {

      return res.status(404).json({ message: "Appointment not found in this business" });
    }

    // Obținem statusul "Anulată"
    const canceledStatus = await prisma.appointmentStatus.findFirst({
      where: { name: "Anulată" }
    });

    if (!canceledStatus) {

      return res.status(500).json({ message: "Status 'Anulată' nu a fost găsit" });
    }

    // Ștergem toate notificările pentru această programare
    const notificationTypes = await prisma.notificationType.findMany();
    const appointmentTypeId = notificationTypes.find(type => type.name === 'Programare')?.id;
    
    if (appointmentTypeId) {
      await prisma.notification.deleteMany({
        where: { 
          appointmentId: Number(id),
          notificationTypeId: appointmentTypeId
        }
      });
    }

    // Actualizăm statusul programării
    const updatedAppointment = await prisma.appointment.update({
      where: { 
        id: Number(id)
      },
      data: {
        statusId: canceledStatus.id
      },
      include: {
        client: true,
        employee: true,
        appointmentServices: {
          include: {
            service: true
          }
        }
      }
    });

    // Obținem business-ul pentru email
    const business = await prisma.business.findUnique({
      where: { id: businessId }
    });


    await syncAppointmentsAfterChange(req);

    // Trimite răspunsul înainte de email
    res.json({ 
      appointment: updatedAppointment,
      message: "Appointment canceled successfully" 
    });

    // Trimitere email de anulare în fundal
    setTimeout(async () => {
      try {
        if (updatedAppointment.client.email && business && await shouldSendCancellationEmail(businessId)) {
          const serviceNames = updatedAppointment.appointmentServices
            .map(as => as.service.name)
            .join(', ');
          
          await sendAppointmentCancellationEmail({
            clientEmail: updatedAppointment.client.email,
            clientName: `${updatedAppointment.client.firstName} ${updatedAppointment.client.lastName}`,
            appointmentDate: new Date(updatedAppointment.date),
            serviceName: serviceNames,
            employeeName: `${updatedAppointment.employee.firstName} ${updatedAppointment.employee.lastName}`,
            price: updatedAppointment.price,
            duration: updatedAppointment.duration,
            businessName: business?.name || undefined,
            businessId: businessId,
            locationId: updatedAppointment.locationId
          });
        }

        // Trimitere SMS de anulare (doar pentru Professional și Premium)
        if (updatedAppointment.client.phone && business && await shouldSendCancellationSMS(businessId)) {
          const serviceNames = updatedAppointment.appointmentServices
            .map(as => as.service.name)
            .join(', ');
          
          await sendAppointmentCancellationSMS({
            clientPhone: updatedAppointment.client.phone,
            clientName: `${updatedAppointment.client.firstName} ${updatedAppointment.client.lastName}`,
            appointmentDate: new Date(updatedAppointment.date),
            serviceName: serviceNames,
            employeeName: `${updatedAppointment.employee.firstName} ${updatedAppointment.employee.lastName}`,
            price: updatedAppointment.price,
            duration: updatedAppointment.duration,
            businessName: business?.name || undefined,
            businessId: businessId,
            locationId: updatedAppointment.locationId
          });
        }
      } catch (err) {
        // Error handled silently
      }
    }, 100);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};
