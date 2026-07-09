import { getPrismaClient } from "../utils/prismaClient";
import { Request, Response } from "express";
import { Prisma } from "@prisma/client";

const longMonthNames = [
  "Ianuarie", "Februarie", "Martie", "Aprilie", "Mai", "Iunie",
  "Iulie", "August", "Septembrie", "Octombrie", "Noiembrie", "Decembrie"
];

const shortMonthNames = ["Ian", "Feb", "Mar", "Apr", "Mai", "Iun", "Iul", "Aug", "Sep", "Oct", "Noi", "Dec"];

// Funcție pentru rapoarte detaliate
export const getDetailedReports = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const { locationId, period, customStart, customEnd } = req.query;

    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }

    // Calculează perioada bazată pe selecția utilizatorului
    let startDate: Date;
    let endDate: Date;
    const now = new Date();
    
    switch (period) {
      case 'today':
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
        break;
      case 'yesterday':
        const yesterday = new Date(now);
        yesterday.setDate(yesterday.getDate() - 1);
        startDate = new Date(yesterday.getFullYear(), yesterday.getMonth(), yesterday.getDate());
        endDate = new Date(yesterday.getFullYear(), yesterday.getMonth(), yesterday.getDate(), 23, 59, 59);
        break;
      case 'last7days':
        // Ultimele 7 zile calendaristice (inclusiv azi): azi - 6 zile până la azi
        startDate = new Date(now);
        startDate.setDate(startDate.getDate() - 6);
        startDate.setHours(0, 0, 0, 0);
        endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
        break;
      case 'thisMonth':
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
        break;
      case 'lastMonth':
        startDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        endDate = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);
        break;
      case 'last6months':
        startDate = new Date(now.getFullYear(), now.getMonth() - 6, 1);
        endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
        break;
      case 'thisYear':
        startDate = new Date(now.getFullYear(), 0, 1);
        endDate = new Date(now.getFullYear(), 11, 31, 23, 59, 59);
        break;
      case 'custom':
        if (customStart && customEnd && customStart !== '' && customEnd !== '') {
          startDate = new Date(customStart as string);
          endDate = new Date(customEnd as string);
          endDate.setHours(23, 59, 59, 999);
          
          // Validare că datele sunt valide
          if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
            startDate = new Date(now.getFullYear(), now.getMonth(), 1);
            endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
          }
        } else {
          // Fallback la luna curentă dacă nu sunt date custom
          startDate = new Date(now.getFullYear(), now.getMonth(), 1);
          endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
        }
        break;
      default:
        // Fallback la luna curentă
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
    }


    // === RAPOARTE FINANCIARE ===
    
    // Venituri totale
    const totalRevenueResult = await prisma.earning.aggregate({
      where: {
        locationId: parseInt(locationId as string),
        date: {
          gte: startDate,
          lt: endDate
        }
      },
      _sum: {
        totalPrice: true
      }
    });
    const totalRevenue = totalRevenueResult._sum.totalPrice || 0;

    // Cheltuieli totale
    const totalExpensesResult = await prisma.expense.aggregate({
      where: {
        locationId: parseInt(locationId as string),
        date: {
          gte: startDate,
          lt: endDate
        }
      },
      _sum: {
        amount: true
      }
    });
    const totalExpenses = totalExpensesResult._sum.amount || 0;

    // Ticket mediu
    const avgTicketResult = await prisma.earning.aggregate({
      where: {
        locationId: parseInt(locationId as string),
        date: {
          gte: startDate,
          lt: endDate
        }
      },
      _avg: {
        totalPrice: true
      }
    });
    const averageTicket = Math.round(avgTicketResult._avg.totalPrice || 0);

    // Pentru perioadele "azi" și "ieri", generează manual orele de la 0 la 23
    let manualHours: string[] = [];
    if (period === 'today' || period === 'yesterday') {
      // Generează orele de la 00:00 la 23:00
      for (let hour = 0; hour < 24; hour++) {
        manualHours.push(hour.toString().padStart(2, '0') + ':00');
      }
    }

    // Calculează formatul perioadei bazat pe durata selectată
    const timeDiff = endDate.getTime() - startDate.getTime();
    const daysDiff = Math.ceil(timeDiff / (1000 * 3600 * 24));
    
    let dateFormat: string;
    let periodLabel: string;
    
    if (period === 'last7days') {
      // Forțează agregare pe zile pentru ultimele 7 zile
      dateFormat = 'YYYY-MM-DD';
      periodLabel = 'zile';
    } else if (daysDiff <= 1) {
      // Pentru azi/ieri - afișează pe ore
      dateFormat = 'YYYY-MM-DD HH24:00';
      periodLabel = 'ore';
    } else if (daysDiff <= 7) {
      // Pentru ultimele 7 zile - afișează pe zile
      dateFormat = 'YYYY-MM-DD';
      periodLabel = 'zile';
    } else if (daysDiff <= 90) {
      // Pentru ultimele 3 luni - afișează pe săptămâni
      dateFormat = 'YYYY-"W"WW';
      periodLabel = 'săptămâni';
    } else {
      // Pentru perioade mai lungi - afișează pe luni
      dateFormat = 'YYYY-MM';
      periodLabel = 'luni';
    }

    // Determină pasul pentru generarea seriei continue (pentru a umple cu 0 perioadele fără date)
    let stepInterval = '1 month';
    if (periodLabel === 'ore') stepInterval = '1 hour';
    else if (periodLabel === 'zile') stepInterval = '1 day';
    else if (periodLabel === 'săptămâni') stepInterval = '1 week';

    // Folosește generate_series pentru a include toate perioadele din interval
    const startIso = startDate.toISOString();
    const endIso = endDate.toISOString();
    const df = dateFormat; // alias local pentru lizibilitate
    const locId = parseInt(locationId as string);

    // Evoluția veniturilor - perioade continue + LEFT JOIN pe agregat
    let revenueEvolution: any[];
    
    if (period === 'today' || period === 'yesterday') {
      // Pentru azi/ieri, folosește orele manuale
      const revenueData = await prisma.$queryRaw`
        SELECT 
          EXTRACT(HOUR FROM e.date) as hour,
          COALESCE(SUM(e."totalPrice"), 0) AS amount
        FROM "Earning" e
        WHERE e."locationId" = ${parseInt(locationId as string)}
          AND e.date >= ${startDate}
          AND e.date < ${endDate}
        GROUP BY EXTRACT(HOUR FROM e.date)
        ORDER BY EXTRACT(HOUR FROM e.date)
      ` as any[];
      
      // Creează map pentru acces rapid
      const revenueMap = new Map(revenueData.map((item: any) => [item.hour, item.amount]));
      
      // Generează toate orele cu valorile corespunzătoare
      revenueEvolution = manualHours.map((hour, index) => ({
        period: `${startDate.toISOString().split('T')[0]} ${hour}`,
        amount: revenueMap.get(index) || 0
      }));
    } else {
      // Pentru alte perioade, folosește generate_series
      revenueEvolution = await prisma.$queryRawUnsafe<any[]>(
        `WITH series AS (
          SELECT TO_CHAR(gs, '${df}') AS period
          FROM generate_series('${startIso}'::timestamp, '${endIso}'::timestamp, interval '${stepInterval}') gs
        )
        SELECT s.period,
               COALESCE(SUM(e."totalPrice"), 0) AS amount
        FROM series s
        LEFT JOIN "Earning" e
          ON TO_CHAR(e.date, '${df}') = s.period
         AND e."locationId" = ${locId}
         AND e.date >= '${startIso}'::timestamp
         AND e.date < '${endIso}'::timestamp
        GROUP BY s.period
        ORDER BY s.period`
      );
    }


    // Distribuția cheltuielilor pe categorii - folosind doar câmpurile corecte
    const expenseDistribution = await prisma.$queryRaw`
      SELECT 
        'Cheltuieli' as category,
        COALESCE(SUM(e.amount), 0) as amount
      FROM "Expense" e
      WHERE e."locationId" = ${parseInt(locationId as string)}
        AND e.date >= ${startDate}
        AND e.date < ${endDate}
    ` as any[];

    // Top servicii după venituri - folosind doar câmpurile corecte din schema
    const topServices = await prisma.$queryRaw`
      SELECT 
        s.name,
        COUNT(CASE WHEN a."statusId" = (SELECT id FROM "AppointmentStatus" WHERE name = 'Finalizat') THEN as2."serviceId" END) as appointments,
        COALESCE(SUM(e."totalPrice"), 0) as revenue,
        COALESCE(AVG(e."totalPrice"), 0) as averagePrice,
        CASE 
          WHEN ${totalRevenue} > 0 THEN ROUND((SUM(e."totalPrice")::numeric / ${totalRevenue}) * 100, 2)
          ELSE 0
        END as percentage
      FROM "Service" s
      LEFT JOIN "AppointmentServices" as2 ON s.id = as2."serviceId"
      LEFT JOIN "Appointment" a ON as2."appointmentId" = a.id
        AND a.date >= ${startDate}
        AND a.date < ${endDate}
      LEFT JOIN "Earning" e ON a.id = e.id
        AND e.date >= ${startDate}
        AND e.date < ${endDate}
      WHERE s."locationId" = ${parseInt(locationId as string)}
      GROUP BY s.id, s.name
      ORDER BY revenue DESC
      LIMIT 10
    ` as any[];

    // === RAPOARTE SERVICII ===
    
    // Statistici servicii
    const totalServices = await prisma.service.count({
      where: {
        locationId: parseInt(locationId as string)
      }
    });

    const totalServiceAppointments = await prisma.appointmentServices.count({
      where: {
        service: {
          locationId: parseInt(locationId as string)
        },
        appointment: {
          date: {
            gte: startDate,
            lt: endDate
          }
        }
      }
    });

    const averageServicePrice = await prisma.service.aggregate({
      where: {
        locationId: parseInt(locationId as string)
      },
      _avg: {
        price: true
      }
    });

    const averageServiceDuration = await prisma.service.aggregate({
      where: {
        locationId: parseInt(locationId as string)
      },
      _avg: {
        duration: true
      }
    });

    // Top 5 servicii populare - folosind doar câmpurile corecte
    const popularServices = await prisma.$queryRaw`
      SELECT 
        s.name,
        COALESCE(COUNT(CASE WHEN a."statusId" = (SELECT id FROM "AppointmentStatus" WHERE name = 'Finalizat') THEN as2."serviceId" END), 0) as appointments
      FROM "Service" s
      LEFT JOIN "AppointmentServices" as2 ON s.id = as2."serviceId"
      LEFT JOIN "Appointment" a ON as2."appointmentId" = a.id
        AND a.date >= ${startDate}
        AND a.date < ${endDate}
      WHERE s."locationId" = ${parseInt(locationId as string)}
      GROUP BY s.id, s.name
      ORDER BY appointments DESC
      LIMIT 5
    ` as any[];

    // Distribuția serviciilor pe categorii - folosind doar câmpurile corecte
    const serviceCategories = await prisma.$queryRaw`
      SELECT 
        st.name,
        COALESCE(COUNT(s.id), 0) as count
      FROM "ServiceType" st
      LEFT JOIN "Service" s ON st.id = s."serviceTypeId" AND s."locationId" = ${parseInt(locationId as string)}
      GROUP BY st.id, st.name
      ORDER BY count DESC
    ` as any[];

    // Evoluția serviciilor în timp - adaptată la perioada selectată
    const serviceEvolution = await prisma.$queryRaw`
      SELECT 
        period,
        COALESCE(SUM(appointments), 0) as appointments
      FROM (
        SELECT 
          TO_CHAR(a.date, ${dateFormat}) as period,
          COUNT(CASE WHEN a."statusId" = (SELECT id FROM "AppointmentStatus" WHERE name = 'Finalizat') THEN as2."serviceId" END) as appointments
        FROM "Appointment" a
        LEFT JOIN "AppointmentServices" as2 ON a.id = as2."appointmentId"
        LEFT JOIN "Service" s ON as2."serviceId" = s.id
        WHERE a."locationId" = ${parseInt(locationId as string)}
          AND a.date >= ${startDate}
          AND a.date < ${endDate}
        GROUP BY a.id, TO_CHAR(a.date, ${dateFormat})
      ) as subquery
      GROUP BY period
      ORDER BY period
    ` as any[];

    // Detalii servicii
    const serviceDetails = await prisma.service.findMany({
      where: {
        locationId: parseInt(locationId as string)
      },
      include: {
        serviceType: {
          select: {
            name: true
          }
        },
        _count: {
          select: {
            appointments: true
          }
        }
      }
    });

    // === RAPOARTE CLIENTI ===
    
    // Statistici clienți
    const totalClients = await prisma.client.count({
      where: {
        businessId: (await prisma.location.findUnique({
          where: { id: parseInt(locationId as string) },
          select: { businessId: true }
        }))?.businessId
      }
    });

    // Clienți noi (prima programare în perioada selectată)
    const newClients = await prisma.client.count({
      where: {
        businessId: (await prisma.location.findUnique({
          where: { id: parseInt(locationId as string) },
          select: { businessId: true }
        }))?.businessId,
        appointments: {
          some: {
            locationId: parseInt(locationId as string),
            date: {
              gte: startDate,
              lt: endDate
            }
          }
        },
        createdAt: {
          gte: startDate,
          lt: endDate
        }
      }
    });

    // Clienți recurenți
    const returningClients = totalClients - newClients;

    // Valoare medie client
    const averageClientValue = await prisma.client.aggregate({
      where: {
        businessId: (await prisma.location.findUnique({
          where: { id: parseInt(locationId as string) },
          select: { businessId: true }
        }))?.businessId
      },
      _avg: {
        monthlyAverageEarnings: true
      }
    });

    // Top clienți după valoare
    const topClients = await prisma.client.findMany({
      where: {
        businessId: (await prisma.location.findUnique({
          where: { id: parseInt(locationId as string) },
          select: { businessId: true }
        }))?.businessId
      },
      orderBy: {
        monthlyAverageEarnings: 'desc'
      },
      take: 10,
      select: {
        firstName: true,
        lastName: true,
        monthlyAverageEarnings: true,
        _count: {
          select: {
            appointments: true
          }
        }
      }
    });

    // Evoluția clienților în timp - adaptată la perioada selectată
    const clientEvolution = await prisma.$queryRaw`
      SELECT 
        period,
        COALESCE(SUM(newClients), 0) as newClients,
        COALESCE(SUM(returningClients), 0) as returningClients
      FROM (
        SELECT 
          TO_CHAR(a.date, ${dateFormat}) as period,
          CASE WHEN c."createdAt" >= ${startDate} AND c."createdAt" < ${endDate} THEN 1 ELSE 0 END as newClients,
          CASE WHEN c."createdAt" < ${startDate} THEN 1 ELSE 0 END as returningClients
        FROM "Appointment" a
        LEFT JOIN "Client" c ON a."clientId" = c.id
        WHERE a."locationId" = ${parseInt(locationId as string)}
          AND a.date >= ${startDate}
          AND a.date < ${endDate}
      ) as subquery
      GROUP BY period
      ORDER BY period
    ` as any[];

    // Detalii clienți
    const clientDetails = await prisma.client.findMany({
      where: {
        businessId: (await prisma.location.findUnique({
          where: { id: parseInt(locationId as string) },
          select: { businessId: true }
        }))?.businessId
      },
      include: {
        _count: {
          select: {
            appointments: true
          }
        }
      },
      orderBy: {
        monthlyAverageEarnings: 'desc'
      },
      take: 20
    });

    // === RAPOARTE ANGAJATI ===
    
    // Performanța angajaților - folosind doar câmpurile corecte
    const employeePerformance = await prisma.$queryRaw`
      SELECT 
        CONCAT(e."firstName", ' ', e."lastName") as name,
        COALESCE(SUM(earn."totalPrice"), 0) as revenue
      FROM "Employee" e
      LEFT JOIN "Earning" earn ON e.id = earn."employeeId" 
        AND earn."locationId" = ${parseInt(locationId as string)}
        AND earn.date >= ${startDate}
        AND earn.date < ${endDate}
      WHERE e."locationId" = ${parseInt(locationId as string)}
        AND (e."employeeTypeId" = 4 OR e."isAlsoSpecialist" = true)
        AND e."isWorking" = true
      GROUP BY e.id, e."firstName", e."lastName"
      ORDER BY revenue DESC
    ` as any[];

    // Gradul de ocupare al angajaților - folosind doar câmpurile corecte
    const employeeOccupancy = await prisma.$queryRaw`
      SELECT 
        CONCAT(e."firstName", ' ', e."lastName") as name,
        COALESCE(COUNT(a.id), 0) as appointments,
        CASE 
          WHEN COUNT(a.id) > 0 THEN ROUND((COUNT(a.id) * 100.0 / 30)::numeric, 2)
          ELSE 0
        END as occupancy
      FROM "Employee" e
      LEFT JOIN "Appointment" a ON e.id = a."employeeId" 
        AND a."locationId" = ${parseInt(locationId as string)}
        AND a.date >= ${startDate}
        AND a.date < ${endDate}
        AND a."statusId" = 2
      WHERE e."locationId" = ${parseInt(locationId as string)}
        AND (e."employeeTypeId" = 4 OR e."isAlsoSpecialist" = true)
        AND e."isWorking" = true
      GROUP BY e.id, e."firstName", e."lastName"
      ORDER BY occupancy DESC
    ` as any[];

    // Raport de activitate detaliat - folosind doar câmpurile corecte din schema
    const employeeActivity = await prisma.$queryRaw`
      SELECT 
        CONCAT(e."firstName", ' ', e."lastName") as name,
        et.name as position,
        COALESCE(COUNT(CASE WHEN a."statusId" = 2 THEN a.id END), 0) as completedAppointments,
        COALESCE(SUM(earn."totalPrice"), 0) as revenue,
        CASE 
          WHEN COUNT(CASE WHEN a."statusId" = 2 THEN a.id END) > 0 
          THEN ROUND((SUM(earn."totalPrice") / COUNT(CASE WHEN a."statusId" = 2 THEN a.id END))::numeric, 2)
          ELSE 0
        END as hoursWorked,
        CASE 
          WHEN COUNT(CASE WHEN a."statusId" = 2 THEN a.id END) > 0 
          THEN ROUND((COUNT(CASE WHEN a."statusId" = 2 THEN a.id END) * 100.0 / 30)::numeric, 2)
          ELSE 0
        END as occupancy
      FROM "Employee" e
      LEFT JOIN "EmployeeType" et ON e."employeeTypeId" = et.id
      LEFT JOIN "Appointment" a ON e.id = a."employeeId" 
        AND a."locationId" = ${parseInt(locationId as string)}
        AND a.date >= ${startDate}
        AND a.date < ${endDate}
      LEFT JOIN "Earning" earn ON a.id = earn.id
      WHERE e."locationId" = ${parseInt(locationId as string)}
        AND (e."employeeTypeId" = 4 OR e."isAlsoSpecialist" = true)
        AND e."isWorking" = true
      GROUP BY e.id, e."firstName", e."lastName", et.name
      ORDER BY revenue DESC
    ` as any[];

    // Funcție helper pentru validarea și curățarea datelor cu maxim 2 zecimale
    const safeNumber = (value: any): number => {
      // Verificări de bază
      if (value === null || value === undefined || value === '') {
        return 0;
      }
      
      // Handle BigInt values
      if (typeof value === 'bigint') {
        try {
          const num = Number(value);
          if (isNaN(num) || !isFinite(num)) return 0;
          return Math.round(num * 100) / 100; // 2 zecimale
        } catch {
          return 0;
        }
      }
      
      // Handle string values that might be numbers
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (trimmed === '' || trimmed === 'null' || trimmed === 'undefined') {
          return 0;
        }
        
        const parsed = parseFloat(trimmed);
        if (isNaN(parsed) || !isFinite(parsed)) {
          return 0;
        }
        return Math.round(parsed * 100) / 100; // 2 zecimale
      }
      
      // Handle number values
      if (typeof value === 'number') {
        if (isNaN(value) || !isFinite(value)) {
          return 0;
        }
        return Math.round(value * 100) / 100; // 2 zecimale
      }
      
      // Handle boolean values
      if (typeof value === 'boolean') {
        return value ? 1 : 0;
      }
      
      // Try to convert to number
      try {
        const converted = Number(value);
        if (isNaN(converted) || !isFinite(converted)) {
          return 0;
        }
        return Math.round(converted * 100) / 100; // 2 zecimale
      } catch {
        return 0;
      }
    };

    const safeString = (value: any): string => {
      if (value === null || value === undefined) {
        return '';
      }
      
      // Handle BigInt values
      if (typeof value === 'bigint') {
        try {
          return value.toString();
        } catch {
          return '';
        }
      }
      
      // Convert to string and clean
      const str = String(value);
      return str === 'null' || str === 'undefined' ? '' : str;
    };

    const cleanChartData = (data: any[], valueKey: string): any[] => {
      if (!Array.isArray(data)) return [];
      return data.map(item => ({
        ...item,
        [valueKey]: safeNumber(item[valueKey])
      }));
    };

    // Funcție pentru a converti toate valorile BigInt din obiecte
    const convertBigIntToNumber = (obj: any): any => {
      if (typeof obj === 'bigint') {
        return Number(obj);
      } else if (Array.isArray(obj)) {
        return obj.map(item => convertBigIntToNumber(item));
      } else if (obj !== null && typeof obj === 'object') {
        const converted: any = {};
        for (const key in obj) {
          converted[key] = convertBigIntToNumber(obj[key]);
        }
        return converted;
      }
      return obj;
    };

    res.json({
      // Informații despre perioadă
      periodInfo: {
        periodType: periodLabel,
        dateFormat: dateFormat,
        daysDiff: daysDiff
      },
      // Financiare
      totalRevenue: safeNumber(totalRevenue),
      totalExpenses: safeNumber(totalExpenses),
      averageTicket: safeNumber(averageTicket),
      revenueTrend: 0, // TODO: calcula trend
      expensesTrend: 0, // TODO: calcula trend
      ticketTrend: 0, // TODO: calcula trend
      revenueEvolution: convertBigIntToNumber(revenueEvolution).map((item: any) => ({
        period: safeString(item.period),
        amount: safeNumber(item.amount)
      })),
      expenseDistribution: convertBigIntToNumber(expenseDistribution).map((item: any) => ({
        category: safeString(item.category),
        amount: safeNumber(item.amount)
      })),
      topServices: convertBigIntToNumber(topServices).map((item: any) => ({
        name: safeString(item.name),
        appointments: safeNumber(item.appointments),
        revenue: safeNumber(item.revenue),
        averagePrice: safeNumber(item.averageprice),
        percentage: safeNumber(item.percentage)
      })),

      // Servicii
      totalServices: safeNumber(totalServices),
      totalServiceAppointments: safeNumber(totalServiceAppointments),
      averageServicePrice: safeNumber(Math.round(averageServicePrice._avg.price || 0)),
      averageServiceDuration: safeNumber(Math.round(averageServiceDuration._avg.duration || 0)),
      popularServices: convertBigIntToNumber(popularServices).map((item: any) => ({
        name: safeString(item.name),
        appointments: safeNumber(item.appointments)
      })),
      serviceCategories: convertBigIntToNumber(serviceCategories).map((item: any) => ({
        name: safeString(item.name),
        count: safeNumber(item.count)
      })),
      serviceEvolution: convertBigIntToNumber(serviceEvolution).map((item: any) => ({
        period: safeString(item.period),
        appointments: safeNumber(item.appointments)
      })),
      serviceDetails: serviceDetails.map(service => ({
        name: safeString(service.name),
        category: safeString(service.serviceType?.name || 'Necategorizat'),
        price: safeNumber(service.price),
        duration: safeNumber(service.duration),
        appointments: safeNumber(service._count?.appointments || 0),
        isActive: true
      })),

      // Clienți
      totalClients: safeNumber(totalClients),
      newClients: safeNumber(newClients),
      returningClients: safeNumber(returningClients),
      averageClientValue: safeNumber(Math.round(averageClientValue._avg.monthlyAverageEarnings || 0)),
      topClients: topClients.map(client => ({
        name: safeString(`${client.firstName} ${client.lastName}`),
        totalValue: safeNumber(client.monthlyAverageEarnings)
      })),
      clientEvolution: convertBigIntToNumber(clientEvolution).map((item: any) => ({
        period: safeString(item.period),
        newClients: safeNumber(item.newclients),
        returningClients: safeNumber(item.returningclients)
      })),
      clientDetails: clientDetails.map(client => ({
        name: safeString(`${client.firstName} ${client.lastName}`),
        phone: safeString(client.phone),
        appointments: safeNumber(client._count?.appointments || 0),
        totalValue: safeNumber(client.monthlyAverageEarnings),
        lastVisit: new Date().toLocaleDateString('ro-RO'),
        isNew: client.createdAt >= startDate
      })),

      // Angajați
      employeePerformance: convertBigIntToNumber(employeePerformance).map((emp: any) => ({
        name: safeString(emp.name),
        revenue: safeNumber(emp.revenue)
      })),
      employeeOccupancy: convertBigIntToNumber(employeeOccupancy).map((emp: any) => ({
        name: safeString(emp.name),
        occupancy: safeNumber(emp.occupancy)
      })),
      employeeActivity: convertBigIntToNumber(employeeActivity).map((emp: any) => ({
        name: safeString(emp.name),
        position: safeString(emp.position),
        completedAppointments: safeNumber(emp.completedappointments),
        revenue: safeNumber(emp.revenue),
        hoursWorked: safeNumber(emp.hoursworked),
        occupancy: safeNumber(emp.occupancy)
      }))
    });

  } catch (error) {
    console.error('Error getting detailed reports:', error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

// SMS Usage Reports

// Obține statistici SMS pentru un business într-o anumită lună
export const getSmsUsageByMonth = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const businessId = (req as any).businessId;
    const { year, month } = req.query;

    if (!year || !month) {
      return res.status(400).json({ error: 'Anul și luna sunt obligatorii' });
    }

    const yearNum = parseInt(year as string);
    const monthNum = parseInt(month as string);

    if (isNaN(yearNum) || isNaN(monthNum) || monthNum < 1 || monthNum > 12) {
      return res.status(400).json({ error: 'Anul și luna trebuie să fie numere valide' });
    }

    // Statistici generale pentru luna respectivă
    const totalStats = await prisma.smsUsage.aggregate({
      where: {
        businessId,
        year: yearNum,
        month: monthNum
      },
      _count: {
        id: true
      },
      _sum: {
        cost: true
      }
    });

    // Statistici pe tip de SMS
    const statsByType = await prisma.smsUsage.groupBy({
      by: ['smsType'],
      where: {
        businessId,
        year: yearNum,
        month: monthNum
      },
      _count: {
        id: true
      },
      _sum: {
        cost: true
      }
    });

    // SMS-uri cu erori
    const errorSms = await prisma.smsUsage.findMany({
      where: {
        businessId,
        year: yearNum,
        month: monthNum,
        success: false
      },
      select: {
        id: true,
        smsType: true,
        clientPhone: true,
        errorMessage: true,
        sentAt: true
      },
      orderBy: {
        sentAt: 'desc'
      }
    });

    res.json({
      totalSmsCount: totalStats._count.id || 0,
      totalCost: totalStats._sum.cost || 0,
      statsByType,
      errorSms,
      year: yearNum,
      month: monthNum
    });

  } catch (error) {
    console.error('Eroare la obținerea statisticilor SMS:', error);
    res.status(500).json({ error: 'Eroare la obținerea statisticilor SMS' });
  }
};

// Obține statistici SMS pentru ultimele 12 luni
export const getSmsUsageLast12Months = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const businessId = (req as any).businessId;

    const currentDate = new Date();
    const monthlyStats: Array<{
      year: number;
      month: number;
      monthName: string;
      smsCount: number;
      totalCost: number | any;
    }> = [];

    // Calculăm statisticile pentru ultimele 12 luni
    for (let i = 11; i >= 0; i--) {
      const targetDate = new Date(currentDate);
      targetDate.setMonth(targetDate.getMonth() - i);
      
      const year = targetDate.getFullYear();
      const month = targetDate.getMonth() + 1;

      const stats = await prisma.smsUsage.aggregate({
        where: {
          businessId,
          year,
          month
        },
        _count: {
          id: true
        },
        _sum: {
          cost: true
        }
      });

      monthlyStats.push({
        year,
        month,
        monthName: targetDate.toLocaleDateString('ro-RO', { month: 'long' }),
        smsCount: stats._count.id || 0,
        totalCost: stats._sum.cost || 0
      });
    }

    res.json({
      monthlyStats
    });

  } catch (error) {
    console.error('Eroare la obținerea statisticilor SMS ultimele 12 luni:', error);
    res.status(500).json({ error: 'Eroare la obținerea statisticilor SMS' });
  }
};

