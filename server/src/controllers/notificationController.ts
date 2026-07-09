import { getPrismaClient, getBusinessId, getAllPrismaClients } from "../utils/prismaClient";
import { Request, Response } from 'express';
import cron from 'node-cron';
import { 
  sendAppointmentReminderEmail, 
  getNotificationTimeText,
  sendAppointmentReminderSMS,
  shouldSendReminderEmail, 
  shouldSendReminderSMS 
} from "../utils/smsEmailService";

export const getNotificationTypes = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const notificationTypes = await prisma.notificationType.findMany({
      orderBy: {
        id: 'asc'
      }
    });
    

    res.json(notificationTypes);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getNotifications = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    const { userId } = req.params;
    const { locationId } = req.query;
    
    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    // Obține informațiile utilizatorului pentru a determina tipul de angajat
    const user = await prisma.user.findUnique({
      where: { id: parseInt(userId) },
      include: {
        employee: {
          include: {
            employeeType: true,
            location: {
              include: {
                business: true
              }
            }
          }
        }
      }
    });

    if (!user || !user.employee) {
      return res.status(404).json({ message: "User not found" });
    }

    // Verifică că angajatul aparține business-ului corect (fie prin locație, fie ca administrator)
    const isAdministrator = user.employee.locationId === null;
    const belongsToCorrectBusiness = isAdministrator || user.employee.location?.businessId === businessId;
    
    if (!belongsToCorrectBusiness) {
      return res.status(404).json({ message: "User not found in this business" });
    }

    // Verificăm dacă utilizatorul are permisiunea de vizualizare produse
    const productPermission = await prisma.permission.findFirst({
      where: {
        name: 'Produse',
        permissionTypeId: 1 // Vizualizare
      }
    });

    const hasProductPermission = productPermission ? await prisma.groupPermissions.findFirst({
      where: {
        groupId: user.groupId,
        permissionId: productPermission.id
      }
    }) : null;

    // 1. Obținem toate notificările de programări (isGlobal: false) pentru locația selectată
    const allAppointmentNotifications = await prisma.notification.findMany({
      where: {
        isGlobal: false,
        appointmentId: {
          not: null
        },
        appointment: {
          locationId: parseInt(locationId as string)
        }
      },
      include: {
        notificationType: true,
        appointment: {
          include: {
            client: true,
            employee: {
              include: {
                user: true
              }
            }
          }
        },
        product: true
      }
    });

    // Filtrăm doar notificările pentru utilizatorul curent
    const personalNotifications = allAppointmentNotifications.filter(notif => 
      notif.appointment?.employee?.user?.id === parseInt(userId)
    );

    // 2. Obținem notificările globale (doar dacă are permisiunea de produse) pentru locația selectată
    let globalNotifications: any[] = [];
    if (hasProductPermission) {
      const globalNotifs = await prisma.notification.findMany({
        where: {
          isGlobal: true,
          notificationType: {
            name: {
              in: ['Stoc_Redus', 'Stoc_Epuizat']
            }
          },
          product: {
            locationId: parseInt(locationId as string)
          }
        },
        include: {
          notificationType: true,
          product: {
            include: {
              location: {
                include: {
                  business: true
                }
              }
            }
          },
          userNotificationStatus: {
            where: {
              userId: parseInt(userId)
            }
          }
        }
      });

      // Filtrăm doar notificările care aparțin business-ului curent
      const filteredGlobalNotifs = globalNotifs.filter(notif => 
        notif.product?.location?.businessId === businessId
      );

      // Transformăm notificările globale pentru a include statusul de citit
      globalNotifications = filteredGlobalNotifs.map(notif => {
        const status = notif.userNotificationStatus[0];
        return {
          ...notif,
          isRead: status ? status.isRead : false,
          userStatus: status || null
        };
      });
    }

    // 3. Transformăm notificările personale pentru consistență
    const transformedPersonalNotifications = personalNotifications.map(notif => ({
      ...notif,
      isRead: false, // Notificările personale nu au isRead în modelul Notification
      userStatus: null
    }));

    // 4. Combinăm și sortăm
    const allNotifications = [...transformedPersonalNotifications, ...globalNotifications]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    res.json(allNotifications);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const markNotificationAsRead = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { locationId, userId } = req.query;
  
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    if (!locationId || !userId) {
      return res.status(400).json({ message: "locationId și userId sunt obligatorii" });
    }
    
    // Găsim notificarea
    const notification = await prisma.notification.findUnique({
      where: { id: Number(id) },
      include: {
        appointment: {
          include: {
            employee: {
              include: {
                user: true,
                location: {
                  include: {
                    business: true
                  }
                }
              }
            }
          }
        },
        product: {
          include: {
            location: {
              include: {
                business: true
              }
            }
          }
        }
      }
    });

    if (!notification) {
      return res.status(404).json({ message: "Notification not found" });
    }
    
    // Verificăm business-ul
    if (notification.isGlobal) {
      // Notificare globală
      if (!notification.product || notification.product.location.businessId !== businessId) {
        return res.status(404).json({ message: "Notification not found in this business" });
      }
      
      // Pentru notificări globale, creăm sau actualizăm statusul utilizatorului
      const existingStatus = await prisma.userNotificationStatus.findUnique({
        where: {
          userId_notificationId: {
            userId: parseInt(userId as string),
            notificationId: Number(id)
          }
        }
      });

      if (existingStatus) {
        // Actualizăm statusul existent
        await prisma.userNotificationStatus.update({
          where: { id: existingStatus.id },
          data: { 
            isRead: true,
            readAt: new Date()
          }
        });
      } else {
        // Creăm un status nou
        await prisma.userNotificationStatus.create({
          data: {
            userId: parseInt(userId as string),
            notificationId: Number(id),
            isRead: true,
            readAt: new Date()
          }
        });
      }

      // Returnăm notificarea cu statusul actualizat
      const updatedNotification = await prisma.notification.findUnique({
        where: { id: Number(id) },
        include: {
          notificationType: true,
          product: true,
          userNotificationStatus: {
            where: {
              userId: parseInt(userId as string)
            }
          }
        }
      });

      res.json({
        ...updatedNotification,
        isRead: true,
        userStatus: updatedNotification?.userNotificationStatus[0]
      });
    } else {
      // Notificare personală de programare
      if (!notification.appointment) {
        return res.status(404).json({ message: "Invalid notification" });
      }

      const isAdmin = notification.appointment.employee.locationId === null;
      const belongsToCorrectBusiness = isAdmin || notification.appointment.employee.location?.businessId === businessId;
      
      if (!belongsToCorrectBusiness) {
        return res.status(404).json({ message: "Notification not found in this business" });
      }

      // Verificăm că notificarea aparține utilizatorului curent
      if (notification.appointment.employee.user?.id !== parseInt(userId as string)) {
        return res.status(403).json({ message: "Unauthorized" });
      }

      res.json({
        ...notification,
        isRead: false,
        userStatus: null
      });
    }
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const deleteNotification = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { locationId } = req.query;
  
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    // Găsim notificarea
    const notification = await prisma.notification.findUnique({
      where: { id: Number(id) },
      include: {
        appointment: {
          include: {
            employee: {
              include: {
                location: {
                  include: {
                    business: true
                  }
                }
              }
            }
          }
        },
        product: {
          include: {
            location: {
              include: {
                business: true
              }
            }
          }
        }
      }
    });

    if (!notification) {
      return res.status(404).json({ message: "Notification not found" });
    }
    
    // Verificăm business-ul
    if (notification.isGlobal) {
      // Notificare globală
      if (!notification.product || notification.product.location.businessId !== businessId) {
        return res.status(404).json({ message: "Notification not found in this business" });
      }
    } else {
      // Notificare personală de programare
      if (!notification.appointment) {
        return res.status(404).json({ message: "Invalid notification" });
      }

      const isAdmin = notification.appointment.employee.locationId === null;
      const belongsToCorrectBusiness = isAdmin || notification.appointment.employee.location?.businessId === businessId;
      
      if (!belongsToCorrectBusiness) {
        return res.status(404).json({ message: "Notification not found in this business" });
      }
    }

    // Ștergem notificarea (UserNotificationStatus se șterge automat cu Cascade)
    await prisma.notification.delete({ 
      where: { id: Number(id) } 
    });

    res.json({ message: "Notification deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

// Functii helper pentru creare automată de notificări

export const checkUpcomingAppointments = async () => {
  try {
    // Obținem clientul Prisma pentru mediul curent
    const prismaClients = await getAllPrismaClients();
    
    if (prismaClients.length === 0) {
      return;
    }
    
    for (const prisma of prismaClients) {
      try {
        // Curăță notificările pentru programări care nu mai sunt relevante
        const currentTime = new Date();
        const appointmentNotificationType = await prisma.notificationType.findFirst({
          where: { name: "Programare" }
        });

        if (appointmentNotificationType) {
          // Șterge notificările pentru programări care:
          // 1. Au trecut (data < acum)
          // 2. Nu mai sunt în status "Stabilită" (statusId: 1)
          // 3. Au fost șterse (appointmentId nu mai există)
          
          await prisma.notification.deleteMany({
            where: {
              notificationTypeId: appointmentNotificationType.id,
              OR: [
                // Programări care au trecut
                {
                  appointment: {
                    date: {
                      lt: currentTime
                    }
                  }
                },
                // Programări care nu mai sunt în status "Stabilită" (statusId: 1)
                {
                  appointment: {
                    statusId: {
                      not: 1
                    }
                  }
                },
                // Notificări pentru programări inexistente (șterse)
                {
                  appointment: null
                }
              ]
            }
          });
        }

        // Obținem toate business-urile pentru a verifica programările din fiecare
        const businesses = await prisma.business.findMany();
        
        for (const business of businesses) {
          // Obține timpul de notificare pentru acest business
          const notificationTime = business.notificationTimeAppointment;
          
          // Calculează timpul pentru notificare (implicit 60 de minute înainte)
          const notificationTimeInMs = notificationTime * 60 * 1000;
          const currentTime = new Date();
          const futureTime = new Date(currentTime.getTime() + notificationTimeInMs);

          // Găsește programările care trebuie să înceapă în următoarele X minute pentru acest business
          const upcomingAppointments = await prisma.appointment.findMany({
            where: {
              location: {
                businessId: business.id  // Filtrare prin relația cu location
              },
              date: {
                gte: currentTime,
                lte: futureTime
              },
              statusId: 1
            },
            include: {
              client: true,
              employee: {
                include: {
                  user: true
                }
              },
              appointmentServices: {
                include: {
                  service: true
                }
              }
            }
          });

          // Obține tipul de notificare pentru programări
          const appointmentNotificationType = await prisma.notificationType.findFirst({
            where: { name: "Programare" }
          });

          if (!appointmentNotificationType) {
            continue; // Continuă cu următorul business dacă nu găsește tipul de notificare
          }

          for (const appointment of upcomingAppointments) {
            if (appointment.employee.user) {
              // Verifică dacă există deja o notificare pentru această programare
              const existingNotification = await prisma.notification.findFirst({
                where: {
                  appointmentId: appointment.id,
                  notificationTypeId: appointmentNotificationType.id,
                  isGlobal: false
                }
              });

              if (!existingNotification) {
                const serviceNames = appointment.appointmentServices
                  .map(as => as.service.name)
                  .join(', ');

                // Generează textul pentru timpul de notificare
                const notificationTimeText = getNotificationTimeText(business.notificationTimeAppointment);

                // Creează notificare internă pentru angajat
                await prisma.notification.create({
                  data: {
                    notificationTypeId: appointmentNotificationType.id,
                    description: `Programare cu ${appointment.client.firstName} ${appointment.client.lastName} în ${notificationTimeText}`,
                    appointmentId: appointment.id,
                    isGlobal: false
                  }
                });

                // Emitem eveniment socket pentru actualizarea notificărilor
                const { getIO } = require("../index");
                const io = getIO();
                if (io) {
                  io.emit('refreshData', {
                    type: 'notifications',
                    locationId: appointment.locationId
                  });
                }

                // Trimite email de reminder către client (dacă este activat în setări)
                if (business && await shouldSendReminderEmail(business.id)) {
                  try {
                    await sendAppointmentReminderEmail({
                      clientEmail: appointment.client.email,
                      clientName: `${appointment.client.firstName} ${appointment.client.lastName}`,
                      appointmentDate: appointment.date,
                      serviceName: serviceNames,
                      employeeName: `${appointment.employee.firstName} ${appointment.employee.lastName}`,
                      price: appointment.price,
                      duration: appointment.duration,
                      businessId: business.id,
                      locationId: appointment.locationId,
                      notificationTime: business.notificationTimeAppointment
                    });

                    // Trimite SMS de reminder către client (dacă este activat în setări)
                    if (appointment.client.phone && await shouldSendReminderSMS(business.id)) {
                      try {
                        await sendAppointmentReminderSMS({
                          clientPhone: appointment.client.phone,
                          clientName: `${appointment.client.firstName} ${appointment.client.lastName}`,
                          appointmentDate: appointment.date,
                          serviceName: serviceNames,
                          employeeName: `${appointment.employee.firstName} ${appointment.employee.lastName}`,
                          price: appointment.price,
                          duration: appointment.duration,
                          businessId: business.id,
                          locationId: appointment.locationId,
                          notificationTime: business.notificationTimeAppointment
                        });
                      } catch (smsError) {
                        // Eroare la trimiterea SMS-ului de reminder, dar continuăm cu procesul
                      }
                    }
                  } catch (emailError) {
                    // Eroare la trimiterea emailului de reminder, dar continuăm cu procesul
                  }
                }
              }
            }
          }
        }
        

      } catch (error) {
        // Eroare la verificarea programărilor pentru o bază de date
        try {

        } catch (disconnectError) {
          // Eroare la închiderea conexiunii Prisma
        }
      }
    }
  } catch (error) {
    // Eroare la verificarea programărilor viitoare
  }
};

// Set pentru a preveni procesările simultane
const processingProducts = new Set<string>();

export const checkAndUpdateStockNotifications = async (req: Request, productId: number, locationId: number) => {
  const key = `${productId}-${locationId}`;
  
  // Dacă produsul este deja în curs de procesare, ignorăm această cerere
  if (processingProducts.has(key)) {
    return;
  }
  
  processingProducts.add(key);
  
  try {
    const prisma = getPrismaClient(req); // Folosește detectarea automată a mediului

    // Obține produsul și locația cu business-ul
    const product = await prisma.product.findFirst({
      where: {
        id: productId,
        locationId: locationId  // Filtrare pe locationId
      },
      include: {
        location: {
          include: {
            business: true
          }
        }
      }
    });

    if (!product || !product.location) {
      return;
    }

    const business = product.location.business;

    // Obține tipul de notificare pentru stoc (folosește numele corect din baza de date)
    const stockNotificationType = await prisma.notificationType.findFirst({
      where: { name: "Stoc_Redus" }
    });

    if (stockNotificationType) {
      // Verifică dacă stocul este sub pragul stabilit de business
      if (product.stock <= business.notificationStockProduct) {
        // Verifică dacă există deja o notificare globală pentru acest produs
        const existingNotification = await prisma.notification.findFirst({
          where: {
            productId: product.id,
            notificationTypeId: stockNotificationType.id,
            isGlobal: true
          }
        });

        // Dacă nu există, creăm notificare globală
        if (!existingNotification) {
          await prisma.notification.create({
            data: {
              notificationTypeId: stockNotificationType.id,
              description: `Stocul pentru ${product.name} este scăzut: ${product.stock} bucăți rămase`,
              productId: product.id,
              isGlobal: true
            }
          });
          
          // Emitem eveniment socket pentru actualizarea notificărilor
          const { getIO } = require("../index");
          const io = getIO();
          if (io) {
            io.emit('refreshData', {
              type: 'notifications',
              locationId: locationId
            });
          }
        }
      } else {
        // Stocul nu mai este scăzut, șterge notificarea globală pentru acest produs
        const deleted = await prisma.notification.deleteMany({
          where: {
            productId: product.id,
            notificationTypeId: stockNotificationType.id,
            isGlobal: true
          }
        });
        
        // Dacă am șters notificări, emitem eveniment socket
        if (deleted.count > 0) {
          const { getIO } = require("../index");
          const io = getIO();
          if (io) {
            io.emit('refreshData', {
              type: 'notifications',
              locationId: locationId
            });
          }
        }
      }
    }


  } catch (error) {
    // Eroare la verificarea și actualizarea notificărilor de stoc
  } finally {
    // Eliberăm lock-ul pentru acest produs
    processingProducts.delete(key);
  }
};

checkUpcomingAppointments();

const job = cron.schedule('* * * * *', checkUpcomingAppointments);
job.start();
