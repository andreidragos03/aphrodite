import { Request, Response } from 'express';
import { getPrismaClient, getBusinessId } from "../utils/prismaClient";

type DaySchedule = {
  start: string;
  end: string;
  isClosed: boolean;
};

type WeekSchedule = {
  [key: string]: DaySchedule;
};

type ReducedDaySchedule = {
  date: string;
  start: string;
  end: string;
  description: string;
};

type ClosedDay = {
  date: string;
  description: string;
};

const orderedDays = [
  "Luni",
  "Marți",
  "Miercuri",
  "Joi",
  "Vineri",
  "Sâmbătă",
  "Duminică"
];

const defaultSchedule: WeekSchedule = {
  "Luni": { start: "09:00", end: "21:00", isClosed: false },
  "Marți": { start: "09:00", end: "21:00", isClosed: false },
  "Miercuri": { start: "09:00", end: "21:00", isClosed: false },
  "Joi": { start: "09:00", end: "21:00", isClosed: false },
  "Vineri": { start: "09:00", end: "21:00", isClosed: false },
  "Sâmbătă": { start: "09:00", end: "21:00", isClosed: false },
  "Duminică": { start: "09:00", end: "21:00", isClosed: false }
};

export const getSchedule = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const { locationId } = req.query;
    
    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    let schedule = await prisma.schedule.findFirst({
      where: {
        locationId: parseInt(locationId as string)  // Filtrare pe locationId
      }
    });

    // Dacă nu există program pentru această locație, creează unul default (doar pentru zile reduse și închise)
    if (!schedule) {
      const defaultScheduleData = {
        yearlyReducedDays: [],
        yearlyClosedDays: []
      };

      schedule = await prisma.schedule.create({
        data: {
          yearlyReducedDays: defaultScheduleData.yearlyReducedDays,
          yearlyClosedDays: defaultScheduleData.yearlyClosedDays,
          locationId: parseInt(locationId as string)  // Setează locationId din request
        } as any
      });
    }

    res.json(schedule);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const updateSchedule = async (req: Request, res: Response) => {
  const { yearlyReducedDays, yearlyClosedDays, locationId } = req.body;
  
  try {
    const prisma = getPrismaClient(req);
    
    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    // Verifică dacă există deja un program pentru această locație
    let existingSchedule = await prisma.schedule.findFirst({
      where: {
        locationId: locationId  // Filtrare pe locationId
      }
    });

    let schedule;
    if (existingSchedule) {
      // Actualizează programul existent
      schedule = await prisma.schedule.update({
        where: { 
          id: existingSchedule.id
        },
        data: {
          yearlyReducedDays: yearlyReducedDays || [],
          yearlyClosedDays: yearlyClosedDays || []
        } as any
      });
    } else {
      // Creează un program nou
      schedule = await prisma.schedule.create({
        data: {
          yearlyReducedDays: yearlyReducedDays || [],
          yearlyClosedDays: yearlyClosedDays || [],
          locationId: locationId  // Setează locationId din request
        } as any
      });
    }

    res.json(schedule);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const deleteSchedule = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const { locationId } = req.query;
    
    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    // Găsește programul pentru această locație
    const schedule = await prisma.schedule.findFirst({
      where: {
        locationId: parseInt(locationId as string)  // Filtrare pe locationId
      }
    });
    
    if (!schedule) {
      return res.status(404).json({ message: "Schedule not found for this location" });
    }
    
    await prisma.schedule.delete({ 
      where: { 
        id: schedule.id
      } 
    });
    

    res.json({ message: "Schedule deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};
