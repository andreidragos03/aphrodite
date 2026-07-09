import { Request, Response } from "express";
import { getPrismaClient, getBusinessId } from "../utils/prismaClient";
import { getIO } from "../index";

/**
 * Curăță lock-urile expirate pentru o anumită locație
 */
const cleanupExpiredLocks = async (prisma: any, locationId: number) => {
  await prisma.temporarySlotLock.deleteMany({
    where: {
      locationId: locationId,
      expiresAt: {
        lt: new Date()
      }
    }
  });
};

/**
 * Rezervă temporar un slot (5 minute)
 * POST /slot-locks/reserve
 */
export const reserveSlot = async (req: Request, res: Response) => {
  const { employeeId, date, duration, sessionId, locationId } = req.body;

  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);

    // Validare input
    if (!employeeId || !date || !duration || !sessionId || !locationId) {
      return res.status(400).json({ 
        message: "Toate câmpurile sunt obligatorii: employeeId, date, duration, sessionId, locationId" 
      });
    }

    // Verificăm că angajatul aparține acestei locații/business
    const employee = await prisma.employee.findFirst({
      where: {
        id: employeeId,
        OR: [
          { locationId: locationId },
          { locationId: null }
        ]
      }
    });

    if (!employee) {
      return res.status(404).json({ message: "Angajatul nu a fost găsit în această locație" });
    }

    // Curățăm lock-urile expirate
    await cleanupExpiredLocks(prisma, locationId);

    const startDate = new Date(date);
    const endDate = new Date(startDate.getTime() + duration * 60000);

    // Verificăm dacă există lock-uri active pentru acest interval (de la alți utilizatori)
    const existingLocks = await prisma.temporarySlotLock.findMany({
      where: {
        employeeId: employeeId,
        locationId: locationId,
        sessionId: {
          not: sessionId // Excludem lock-urile proprii
        },
        expiresAt: {
          gte: new Date() // Lock-uri care nu au expirat
        },
        OR: [
          // Lock existent care începe înainte și se suprapune
          {
            AND: [
              { date: { lt: endDate } },
              {
                date: {
                  gte: prisma.$queryRaw`${startDate} - INTERVAL '1 minute' * duration`
                }
              }
            ]
          },
          // Lock existent care începe în intervalul nostru
          {
            AND: [
              { date: { gte: startDate } },
              { date: { lt: endDate } }
            ]
          }
        ]
      }
    });

    // Verificăm suprapunerea manual pentru mai multă precizie
    const hasOverlap = existingLocks.some((lock: any) => {
      const lockStart = new Date(lock.date);
      const lockEnd = new Date(lockStart.getTime() + lock.duration * 60000);
      
      // Două intervale se suprapun dacă:
      // start1 < end2 && end1 > start2
      return startDate < lockEnd && endDate > lockStart;
    });

    if (hasOverlap) {
      return res.status(409).json({ 
        message: "Acest slot este temporar rezervat de un alt utilizator. Vă rugăm să alegeți alt interval.",
        type: "slot_locked"
      });
    }

    // Verificăm dacă există programări confirmate în acest interval
    const existingAppointments = await prisma.appointment.findMany({
      where: {
        employeeId: employeeId,
        locationId: locationId,
        statusId: {
          in: [1, 4] // Stabilită și În desfășurare
        }
      }
    });

    // Verificăm suprapunerea cu programările existente
    const hasAppointmentConflict = existingAppointments.some((appointment: any) => {
      const apptStart = new Date(appointment.date);
      const apptEnd = new Date(apptStart.getTime() + appointment.duration * 60000);
      
      return startDate < apptEnd && endDate > apptStart;
    });

    if (hasAppointmentConflict) {
      return res.status(409).json({ 
        message: "Acest slot nu mai este disponibil. Vă rugăm să alegeți alt interval.",
        type: "slot_taken"
      });
    }

    // Ștergem lock-ul vechi al acestui session (dacă există)
    await prisma.temporarySlotLock.deleteMany({
      where: {
        sessionId: sessionId,
        locationId: locationId
      }
    });

    // Creăm noul lock (5 minute)
    const newLock = await prisma.temporarySlotLock.create({
      data: {
        employeeId: employeeId,
        date: startDate,
        duration: duration,
        sessionId: sessionId,
        locationId: locationId,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000) // 5 minute
      }
    });

    // Emitem eveniment socket pentru actualizarea lock-urilor
    const io = getIO();
    if (io) {
      io.emit('refreshData', { 
        type: 'slot-locks',
        locationId: locationId
      });
    }

    res.json({ 
      success: true,
      lock: newLock,
      message: "Slotul a fost rezervat pentru 5 minute"
    });

  } catch (error) {
    console.error("Eroare la rezervarea slotului:", error);
    res.status(500).json({ message: "Eroare internă la rezervarea slotului" });
  }
};

/**
 * Eliberează un lock temporar
 * DELETE /slot-locks/release
 */
export const releaseSlot = async (req: Request, res: Response) => {
  const { sessionId } = req.body;

  try {
    const prisma = getPrismaClient(req);

    if (!sessionId) {
      return res.status(400).json({ message: "sessionId este obligatoriu" });
    }

    // Găsim lock-urile pentru a obține locationId
    const locks = await prisma.temporarySlotLock.findMany({
      where: {
        sessionId: sessionId
      },
      select: {
        locationId: true
      }
    });

    // Ștergem toate lock-urile acestui session
    await prisma.temporarySlotLock.deleteMany({
      where: {
        sessionId: sessionId
      }
    });

    // Emitem eveniment socket pentru fiecare locație afectată
    if (locks.length > 0) {
      const io = getIO();
      if (io) {
        const uniqueLocationIds = [...new Set(locks.map(lock => lock.locationId))];
        uniqueLocationIds.forEach(locationId => {
          io.emit('refreshData', { 
            type: 'slot-locks',
            locationId: locationId
          });
        });
      }
    }

    res.json({ 
      success: true,
      message: "Lock-ul a fost eliberat cu succes"
    });

  } catch (error) {
    console.error("Eroare la eliberarea lock-ului:", error);
    res.status(500).json({ message: "Eroare internă la eliberarea lock-ului" });
  }
};

/**
 * Obține toate lock-urile active pentru o anumită locație și angajat
 * GET /slot-locks?employeeId=X&locationId=Y
 */
export const getActiveLocks = async (req: Request, res: Response) => {
  const { employeeId, locationId } = req.query;

  try {
    const prisma = getPrismaClient(req);

    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }

    // Curățăm lock-urile expirate
    await cleanupExpiredLocks(prisma, parseInt(locationId as string));

    const where: any = {
      locationId: parseInt(locationId as string),
      expiresAt: {
        gte: new Date()
      }
    };

    if (employeeId) {
      where.employeeId = parseInt(employeeId as string);
    }

    const activeLocks = await prisma.temporarySlotLock.findMany({
      where: where,
      orderBy: {
        date: 'asc'
      }
    });

    res.json(activeLocks);

  } catch (error) {
    console.error("Eroare la obținerea lock-urilor:", error);
    res.status(500).json({ message: "Eroare internă la obținerea lock-urilor" });
  }
};

/**
 * Prelungește un lock existent (resetează expirarea la +5 minute)
 * POST /slot-locks/extend
 */
export const extendLock = async (req: Request, res: Response) => {
  const { sessionId } = req.body;

  try {
    const prisma = getPrismaClient(req);

    if (!sessionId) {
      return res.status(400).json({ message: "sessionId este obligatoriu" });
    }

    // Găsim lock-ul activ al acestui session
    const existingLock = await prisma.temporarySlotLock.findFirst({
      where: {
        sessionId: sessionId,
        expiresAt: {
          gte: new Date()
        }
      }
    });

    if (!existingLock) {
      return res.status(404).json({ 
        message: "Lock-ul a expirat sau nu există",
        type: "lock_expired"
      });
    }

    // Prelungim lock-ul cu încă 5 minute
    const updatedLock = await prisma.temporarySlotLock.update({
      where: {
        id: existingLock.id
      },
      data: {
        expiresAt: new Date(Date.now() + 5 * 60 * 1000)
      }
    });

    res.json({ 
      success: true,
      lock: updatedLock,
      message: "Lock-ul a fost prelungit cu 5 minute"
    });

  } catch (error) {
    console.error("Eroare la prelungirea lock-ului:", error);
    res.status(500).json({ message: "Eroare internă la prelungirea lock-ului" });
  }
};

