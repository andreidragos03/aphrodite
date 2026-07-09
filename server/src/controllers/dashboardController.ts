import { getPrismaClient } from "../utils/prismaClient";
import { Request, Response } from "express";

const longMonthNames = [
  "Ianuarie", "Februarie", "Martie", "Aprilie", "Mai", "Iunie",
  "Iulie", "August", "Septembrie", "Octombrie", "Noiembrie", "Decembrie"
];

const shortMonthNames = ["Ian", "Feb", "Mar", "Apr", "Mai", "Iun", "Iul", "Aug", "Sep", "Oct", "Noi", "Dec"];

const fillMissingMonths = <T extends Record<string, any>>(rawData: T[], keys: (keyof T)[], year?: number): T[] => {
  // Dacă year este undefined (cazul "toți anii"), sortăm datele cronologic
  if (year === undefined) {
    return rawData.sort((a: any, b: any) => {
      const [yearA, monthA] = a.month.split('-').map(Number);
      const [yearB, monthB] = b.month.split('-').map(Number);
      
      // Sortăm mai întâi după an, apoi după lună
      if (yearA !== yearB) {
        return yearA - yearB;
      }
      return monthA - monthB;
    });
  }
  
  const currentYear = year;
  const result: T[] = [];
  
  // Iterăm prin toate lunile anului (ianuarie până decembrie)
  for (let month = 1; month <= 12; month++) {
    const monthKey = `${currentYear}-${String(month).padStart(2, '0')}`;
    const existingData = rawData.find((item: any) => item.month === monthKey);
    
    if (existingData) {
      result.push(existingData);
    } else {
      const emptyData: any = { month: monthKey };
      keys.forEach(key => {
        emptyData[key] = 0;
      });
      result.push(emptyData as T);
    }
  }
  
  return result;
};

const convertBigIntToNumber = (obj: any) => {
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

const addMonthFormatting = (data: any[], monthField: string = 'month') => {
  return data.map(item => {
    const [year, month] = item[monthField].split('-');
    const monthIndex = parseInt(month) - 1;
    return {
      ...item,
      monthShort: shortMonthNames[monthIndex],
      monthLong: longMonthNames[monthIndex]
    };
  });
};

const groupByMonthForAllYears = <T extends Record<string, any>>(data: T[], valueKeys: string[]): T[] => {
  const monthGroups = new Map<string, any>();
  
  // Inițializează toate lunile cu valori 0
  for (let month = 1; month <= 12; month++) {
    const monthKey = String(month).padStart(2, '0');
    const emptyGroup: any = { month: `2024-${monthKey}` }; // Folosim 2024 ca an de referință
    valueKeys.forEach(key => {
      emptyGroup[key] = 0;
    });
    monthGroups.set(monthKey, emptyGroup);
  }
  
  // Adună datele existente
  data.forEach(item => {
    const [year, month] = item.month.split('-');
    const monthKey = String(month).padStart(2, '0');
    
    if (monthGroups.has(monthKey)) {
      const existingGroup = monthGroups.get(monthKey);
      valueKeys.forEach(key => {
        existingGroup[key] += item[key] || 0;
      });
    }
  });
  
  // Returnăm toate lunile în ordine de la 01 la 12
  const result: T[] = [];
  for (let month = 1; month <= 12; month++) {
    const monthKey = String(month).padStart(2, '0');
    result.push(monthGroups.get(monthKey));
  }
  return result;
};

const createMonthlyMap = (earningsData: any[], field: '_sum.totalPrice' | '_sum.amount' | '_sum.discount') => {
  const map = new Map<string, number>();
  earningsData.forEach(item => {
    const monthKey = `${new Date(item.date).getFullYear()}-${String(new Date(item.date).getMonth() + 1).padStart(2, '0')}`;
    const value = field === '_sum.totalPrice' ? item._sum.totalPrice : 
                  field === '_sum.amount' ? item._sum.amount : 
                  item._sum.discount;
    map.set(monthKey, (map.get(monthKey) || 0) + (value || 0));
  });
  return map;
};

const processMonthlyData = (maps: Map<string, number>[], valueKeys: string[], selectedYear: number | null) => {
  // Combină toate map-urile pentru a obține toate lunile
  const allMonthKeys = new Set<string>();
  maps.forEach(map => {
    Array.from(map.keys()).forEach(key => allMonthKeys.add(key));
  });

  let data = Array.from(allMonthKeys).map(month => {
    const result: any = { month };
    valueKeys.forEach((key, index) => {
      const map = maps[index];
      result[key] = map ? (map.get(month) || 0) : 0;
    });
    return result;
  });

  if (selectedYear === null) {
    data = groupByMonthForAllYears(data, valueKeys);
  } else {
    data = fillMissingMonths(data, valueKeys, selectedYear);
  }

  return addMonthFormatting(data);
};

// Funcție nouă pentru statistici zilnice (Dashboard)
export const getDailyStatistics = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const { locationId } = req.query;

    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }

    const today = new Date();
    const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const endOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59);

    // Programări de azi
    const todayAppointments = await prisma.appointment.findMany({
      where: {
        locationId: parseInt(locationId as string),
        date: {
          gte: startOfDay,
          lte: endOfDay
        }
      },
      include: {
        client: {
          select: {
            firstName: true,
            lastName: true
          }
        },
        employee: {
          select: {
            firstName: true,
            lastName: true
          }
        },
        status: {
          select: {
            name: true
          }
        },
        appointmentServices: {
          include: {
            service: {
              select: {
                name: true
              }
            }
          }
        }
      },
      orderBy: {
        date: 'asc'
      }
    });

    // Venituri de azi
    const todayEarnings = await prisma.earning.aggregate({
      where: {
        locationId: parseInt(locationId as string),
        date: {
          gte: startOfDay,
          lte: endOfDay
        }
      },
      _sum: {
        totalPrice: true
      }
    });

    // Clienți noi de azi
    const location = await prisma.location.findUnique({
      where: { id: parseInt(locationId as string) },
      select: { businessId: true }
    });

    const newClientsToday = await prisma.client.count({
      where: {
        businessId: location?.businessId,
        createdAt: {
          gte: startOfDay,
          lte: endOfDay
        }
      }
    });

    // Calculez trend-urile comparând cu ziua precedentă
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const startOfYesterday = new Date(yesterday);
    startOfYesterday.setHours(0, 0, 0, 0);
    const endOfYesterday = new Date(yesterday);
    endOfYesterday.setHours(23, 59, 59, 999);

    // Programările de ieri
    const yesterdayAppointments = await prisma.appointment.findMany({
      where: {
        locationId: parseInt(locationId as string),
        date: {
          gte: startOfYesterday,
          lte: endOfYesterday
        }
      },
      include: {
        status: true
      }
    });

    const yesterdayAppointmentStats = {
      total: yesterdayAppointments.length,
      completed: yesterdayAppointments.filter(app => app.status.name === 'Finalizată').length
    };

    // Încasările de ieri
    const yesterdayEarnings = await prisma.earning.aggregate({
      where: {
        locationId: parseInt(locationId as string),
        date: {
          gte: startOfYesterday,
          lte: endOfYesterday
        }
      },
      _sum: {
        totalPrice: true
      }
    });

    // Clienții noi de ieri
    const newClientsYesterday = await prisma.client.count({
      where: {
        businessId: location?.businessId,
        createdAt: {
          gte: startOfYesterday,
          lte: endOfYesterday
        }
      }
    });

    // Următoarea programare
    const nextAppointment = await prisma.appointment.findFirst({
      where: {
        locationId: parseInt(locationId as string),
        date: {
          gte: new Date()
        },
        statusId: 1 // Stabilită
      },
      include: {
        client: {
          select: {
            firstName: true,
            lastName: true
          }
        },
        employee: {
          select: {
            firstName: true,
            lastName: true
          }
        },
        appointmentServices: {
          include: {
            service: {
              select: {
                name: true
              }
            }
          }
        }
      },
      orderBy: {
        date: 'asc'
      }
    });

    // Statistici pentru programările de azi
    const appointmentStats = {
      total: todayAppointments.length,
      completed: todayAppointments.filter(app => app.statusId === 2).length,
      cancelled: todayAppointments.filter(app => app.statusId === 3).length,
      scheduled: todayAppointments.filter(app => app.statusId === 1).length
    };

    // Calculez trend-urile
    const todayTotal = todayAppointments.length;
    const yesterdayTotal = yesterdayAppointmentStats.total;
    const todayEarningsValue = todayEarnings._sum.totalPrice || 0;
    const yesterdayEarningsValue = yesterdayEarnings._sum.totalPrice || 0;
    const todayCompleted = appointmentStats.completed;
    const yesterdayCompleted = yesterdayAppointmentStats.completed;

    // Calculez încasările estimate pe baza programărilor programate
    const estimatedEarnings = todayAppointments
      .filter(app => app.statusId === 1)
      .reduce((sum, appointment) => sum + appointment.price, 0);

    // NOTĂ: Mutăm calculul gradului de ocupare după ce obținem lista angajaților activi din ziua curentă,
    // pentru a calcula corect raportul la nivel de salon: (timp total programări) / (număr angajați activi × 480 minute)

    // Calculez trend-urile pentru toate metricile
    const yesterdayEstimatedEarnings = yesterdayAppointments
      .filter(app => app.statusId === 1)
      .reduce((sum, appointment) => sum + appointment.price, 0);

    const yesterdayTotalTime = yesterdayAppointments
      .filter(app => app.statusId === 1 || app.statusId === 2)
      .reduce((sum, appointment) => sum + appointment.duration, 0);

    // Calculează clienții noi și recurenți de ieri pentru trend
    const yesterdayClientStats = await prisma.appointment.findMany({
      where: {
        locationId: parseInt(locationId as string),
        date: {
          gte: startOfYesterday,
          lte: endOfYesterday
        },
        statusId: {
          in: [1, 2, 3] // Stabilită, Finalizată și Anulată
        }
      },
      include: {
        client: {
          include: {
            appointments: {
              where: {
                date: {
                  lt: startOfYesterday // Programări anterioare zilei de ieri
                },
                statusId: 2, // Doar programările finalizate
                // Verifică toate locațiile din același business
                location: {
                  businessId: location?.businessId
                }
              }
            }
          }
        }
      }
    });

    // Procesează statisticile clienților de ieri
    const yesterdayUniqueClients = new Map();
    yesterdayClientStats.forEach(appointment => {
      const clientId = appointment.client.id;
      if (!yesterdayUniqueClients.has(clientId)) {
        // Un client este nou dacă nu are programări anterioare finalizate în tot businessul
        const hasHistoricalAppointments = appointment.client.appointments.length > 0;
        yesterdayUniqueClients.set(clientId, {
          isNew: !hasHistoricalAppointments,
          isRecurring: hasHistoricalAppointments
        });
      }
    });

    const yesterdayClientTypeStats = Array.from(yesterdayUniqueClients.values());
    const yesterdayNewClientsCount = yesterdayClientTypeStats.filter(client => client.isNew).length;
    const yesterdayRecurringClientsCount = yesterdayClientTypeStats.filter(client => client.isRecurring).length;


    // Clienții în salon (programări în curs)
    const now = new Date();
    const clientsInSalon = await prisma.appointment.findMany({
      where: {
        locationId: parseInt(locationId as string),
        date: {
          gte: startOfDay,
          lte: endOfDay
        },
        statusId: 1 // Stabilită
      },
      include: {
        client: {
          select: {
            firstName: true,
            lastName: true
          }
        },
        employee: {
          select: {
            firstName: true,
            lastName: true
          }
        },
        appointmentServices: {
          include: {
            service: {
              select: {
                name: true
              }
            }
          }
        }
      },
      orderBy: {
        date: 'asc'
      }
    });

    // Filtrează doar programările care sunt într-adevăr în curs
    const activeAppointments = clientsInSalon.filter(appointment => {
      const appointmentEnd = new Date(appointment.date);
      appointmentEnd.setMinutes(appointmentEnd.getMinutes() + appointment.duration);
      return appointmentEnd > now; // Programarea nu s-a terminat încă
    });

    // Gradul de ocupare al personalului (Specialiști sau cei cu isAlsoSpecialist: true)
    const employees = await prisma.employee.findMany({
      where: {
        locationId: parseInt(locationId as string),
        isWorking: true,
        OR: [
          {
            employeeType: {
              name: "Specialist"
            }
          },
          {
            isAlsoSpecialist: true
          }
        ]
      },
      include: {
        employeeType: true,
        appointments: {
          where: {
            date: {
              gte: startOfDay,
              lte: endOfDay
            },
            statusId: {
              in: [1, 2] // Stabilită și Finalizată
            }
          },
          include: {
            client: {
              select: {
                firstName: true,
                lastName: true
              }
            }
          }
        }
      }
    });

    // Helpers pentru programul angajaților (week A/B + zile în română)
    const getWeekType = (date: Date) => {
      const epochStart = new Date('1970-01-01');
      const daysSinceEpoch = Math.floor((date.getTime() - epochStart.getTime()) / (24 * 60 * 60 * 1000));
      const weeksSinceEpoch = Math.floor(daysSinceEpoch / 7);
      return weeksSinceEpoch % 2 === 0 ? 'weekA' : 'weekB';
    };
    const romanianWeekDays = [
      'Duminică', 'Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă'
    ];

    const getEmployeeWorkingMinutesForDate = (employee: any, date: Date): number => {
      try {
        const schedule = (employee as any).schedule;
        if (!schedule) return 0;
        const weekType = getWeekType(date);
        const dayName = romanianWeekDays[date.getDay()];
        const daySchedule = schedule?.[weekType]?.[dayName];
        if (!daySchedule || daySchedule.isClosed) return 0;
        const start: string | undefined = daySchedule.start;
        const end: string | undefined = daySchedule.end;
        if (!start || !end) return 0;
        const [sh, sm] = start.split(':').map((n: string) => parseInt(n, 10));
        const [eh, em] = end.split(':').map((n: string) => parseInt(n, 10));
        const startMinutes = sh * 60 + (sm || 0);
        const endMinutes = eh * 60 + (em || 0);
        return Math.max(0, endMinutes - startMinutes);
      } catch {
        return 0;
      }
    };

    // Filtrează doar specialiștii care lucrează astăzi
    const employeesWorkingToday = employees.filter(employee => {
      const workingDayMinutes = getEmployeeWorkingMinutesForDate(employee, today);
      return workingDayMinutes > 0; // Doar angajații care au program de lucru astăzi
    });

    // Calculează gradul de ocupare pentru fiecare angajat care lucrează astăzi
    const employeeOccupancy = employeesWorkingToday.map(employee => {
      const totalAppointmentTime = employee.appointments.reduce((total, appointment) => {
        return total + appointment.duration;
      }, 0);

      const workingDayMinutes = getEmployeeWorkingMinutesForDate(employee, today);
      const occupancyRate = workingDayMinutes > 0 
        ? Math.min(100, Math.round((totalAppointmentTime / workingDayMinutes) * 100))
        : 0;
      
      // Programarea curentă (dacă există)
      const currentAppointment = employee.appointments.find(appointment => {
        const appointmentStart = new Date(appointment.date);
        const appointmentEnd = new Date(appointment.date);
        appointmentEnd.setMinutes(appointmentEnd.getMinutes() + appointment.duration);
        return appointmentStart <= now && appointmentEnd > now;
      });

      return {
        id: employee.id,
        firstName: employee.firstName,
        lastName: employee.lastName,
        occupancyRate,
        totalAppointments: employee.appointments.length,
        totalMinutes: totalAppointmentTime,
        isCurrentlyBusy: !!currentAppointment,
        currentClient: currentAppointment ? {
          firstName: currentAppointment.client.firstName,
          lastName: currentAppointment.client.lastName
        } : null
      };
    });

    // Gradul de ocupare al salonului la nivel agregat (astăzi)
    // Folosim doar angajații care lucrează astăzi
    const activeEmployeesCount = employeesWorkingToday.length;
    const totalAppointmentTimeToday = todayAppointments
      .filter(app => app.statusId === 1 || app.statusId === 2)
      .reduce((sum, appointment) => sum + appointment.duration, 0);
    // Capacitate reală azi din programul fiecărui angajat care lucrează astăzi
    const totalSalonCapacityToday = employeesWorkingToday.reduce((sum, emp) => sum + getEmployeeWorkingMinutesForDate(emp, today), 0);
    const salonOccupancyRate = totalSalonCapacityToday > 0 
      ? Math.min(100, Math.round((totalAppointmentTimeToday / totalSalonCapacityToday) * 100))
      : 0;

    // Gradul de ocupare de ieri pentru trend (folosim același număr de angajați activi ca referință)
    const totalAppointmentTimeYesterday = yesterdayAppointments
      .filter(app => app.statusId === 1 || app.statusId === 2)
      .reduce((sum, appointment) => sum + appointment.duration, 0);
    // Capacitate reală ieri din programul fiecărui angajat (aceiași angajați activi azi, dar după programul de ieri)
    const totalSalonCapacityYesterday = employees.reduce((sum, emp) => sum + getEmployeeWorkingMinutesForDate(emp, startOfYesterday), 0);
    const yesterdaySalonOccupancy = totalSalonCapacityYesterday > 0
      ? Math.min(100, Math.round((totalAppointmentTimeYesterday / totalSalonCapacityYesterday) * 100))
      : 0;

    // Clienți noi vs recurenți (pentru pie chart)
    const clientStats = await prisma.appointment.findMany({
      where: {
        locationId: parseInt(locationId as string),
        date: {
          gte: startOfDay,
          lte: endOfDay
        },
        statusId: {
            in: [1, 2, 3] // Stabilită, Finalizată și Anulată
        }
      },
      include: {
        client: {
          include: {
            appointments: {
              where: {
                date: {
                  lt: startOfDay // Programări anterioare zilei de azi
                },
                statusId: 2, // Doar programările finalizate
                // Verifică toate locațiile din același business
                location: {
                  businessId: location?.businessId
                }
              }
            }
          }
        }
      }
    });

    // Procesează statisticile clienților
    const uniqueClients = new Map();
    clientStats.forEach(appointment => {
      const clientId = appointment.client.id;
      if (!uniqueClients.has(clientId)) {
        // Un client este nou dacă nu are programări anterioare finalizate în tot businessul
        const hasHistoricalAppointments = appointment.client.appointments.length > 0;
        uniqueClients.set(clientId, {
          isNew: !hasHistoricalAppointments,
          isRecurring: hasHistoricalAppointments
        });
      }
    });

    const clientTypeStats = Array.from(uniqueClients.values());
    const newClientsCount = clientTypeStats.filter(client => client.isNew).length;
    const recurringClientsCount = clientTypeStats.filter(client => client.isRecurring).length;

    const clientDistribution = {
      newClients: newClientsCount,
      recurringClients: recurringClientsCount,
      total: newClientsCount + recurringClientsCount
    };

    // Calculează trend-urile cu toate variabilele disponibile
    const trends = {
      appointments: {
        value: todayTotal - yesterdayTotal,
        isPositive: todayTotal >= yesterdayTotal,
        percentage: yesterdayTotal > 0 ? Math.round(((todayTotal - yesterdayTotal) / yesterdayTotal) * 100) : (todayTotal > 0 ? todayTotal * 100 : 0)
      },
      salonOccupancy: {
        value: salonOccupancyRate - yesterdaySalonOccupancy,
        isPositive: salonOccupancyRate >= yesterdaySalonOccupancy,
        percentage: yesterdaySalonOccupancy > 0 ? Math.round(((salonOccupancyRate - yesterdaySalonOccupancy) / yesterdaySalonOccupancy) * 100) : (salonOccupancyRate > 0 ? salonOccupancyRate * 10 : 0)
      },
      estimatedEarnings: {
        value: estimatedEarnings - yesterdayEstimatedEarnings,
        isPositive: estimatedEarnings >= yesterdayEstimatedEarnings,
        percentage: yesterdayEstimatedEarnings > 0 ? Math.round(((estimatedEarnings - yesterdayEstimatedEarnings) / yesterdayEstimatedEarnings) * 100) : (estimatedEarnings > 0 ? Math.min(999, Math.round(estimatedEarnings / 10)) : 0)
      },
      realizedEarnings: {
        value: todayEarningsValue - yesterdayEarningsValue,
        isPositive: todayEarningsValue >= yesterdayEarningsValue,
        percentage: yesterdayEarningsValue > 0 ? Math.round(((todayEarningsValue - yesterdayEarningsValue) / yesterdayEarningsValue) * 100) : (todayEarningsValue > 0 ? Math.min(999, Math.round(todayEarningsValue / 10)) : 0)
      },
      newClients: {
        value: newClientsCount - yesterdayNewClientsCount,
        isPositive: newClientsCount >= yesterdayNewClientsCount,
        percentage: yesterdayNewClientsCount > 0 ? Math.round(((newClientsCount - yesterdayNewClientsCount) / yesterdayNewClientsCount) * 100) : (newClientsCount > 0 ? newClientsCount * 100 : 0)
      },
      recurringClients: {
        value: recurringClientsCount - yesterdayRecurringClientsCount,
        isPositive: recurringClientsCount >= yesterdayRecurringClientsCount,
        percentage: yesterdayRecurringClientsCount > 0 ? Math.round(((recurringClientsCount - yesterdayRecurringClientsCount) / yesterdayRecurringClientsCount) * 100) : (recurringClientsCount > 0 ? recurringClientsCount * 100 : 0)
      }
    };

    // Următoarele 5 programări de astăzi
    const endOfToday = new Date(today);
    endOfToday.setHours(23, 59, 59, 999);
    
    const upcomingAppointments = await prisma.appointment.findMany({
      where: {
        locationId: parseInt(locationId as string),
        date: {
          gt: now,
          lte: endOfToday
        },
        statusId: 1 // Doar programările cu statusul "Stabilită"
      },
      include: {
        client: {
          select: {
            firstName: true,
            lastName: true
          }
        },
        employee: {
          select: {
            firstName: true,
            lastName: true
          }
        },
        appointmentServices: {
          include: {
            service: {
              select: {
                name: true
              }
            }
          }
        }
      },
      orderBy: {
        date: 'asc'
      },
      take: 5
    });

    // Top servicii populare de azi
    const todayTopServices = await prisma.appointmentServices.findMany({
      where: {
        appointment: {
          locationId: parseInt(locationId as string),
          date: {
            gte: startOfDay,
            lte: endOfDay
          }
        }
      },
      include: {
        service: {
          select: {
            name: true,
            price: true
          }
        }
      }
    });

    // Procesează și grupează serviciile
    const serviceStats = new Map();
    todayTopServices.forEach(appointmentService => {
      const serviceName = appointmentService.service.name;
      const servicePrice = appointmentService.service.price;
      
      const current = serviceStats.get(serviceName) || { 
        count: 0, 
        totalRevenue: 0,
        averagePrice: servicePrice 
      };
      
      serviceStats.set(serviceName, {
        count: current.count + 1,
        totalRevenue: current.totalRevenue + servicePrice,
        averagePrice: servicePrice
      });
    });

    // Sortează și ia top 3
    const topServices = Array.from(serviceStats.entries())
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 3)
      .map(([serviceName, stats]) => ({
        name: serviceName,
        count: stats.count,
        totalRevenue: stats.totalRevenue,
        averagePrice: stats.averagePrice
      }));

    // Mini-trend pentru ultimele 7 zile (pentru graficul mic)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(today.getDate() - 6);
    
    const weeklyEarnings = await prisma.earning.groupBy({
      by: ['date'],
      where: {
        locationId: parseInt(locationId as string),
        date: {
          gte: sevenDaysAgo,
          lte: endOfDay
        }
      },
      _sum: {
        totalPrice: true
      }
    });

    // Procesează datele pentru mini-grafic
    const weeklyTrend: { date: string; earnings: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const day = new Date();
      day.setDate(today.getDate() - i);
      const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate());
      
      const dayEarning = weeklyEarnings.find(earning => {
        const earningDate = new Date(earning.date);
        return earningDate.toDateString() === dayStart.toDateString();
      });
      
      weeklyTrend.push({
        date: dayStart.toISOString().split('T')[0],
        earnings: dayEarning?._sum.totalPrice || 0
      });
    }

    // Calculează orele de vârf pentru ziua de azi
    const hourlyAppointments = new Map<number, number>();
    
    // Inițializează toate orele de lucru cu 0
    for (let hour = 8; hour <= 20; hour++) {
      hourlyAppointments.set(hour, 0);
    }
    
    // Numără programările pe ore
    todayAppointments.forEach(appointment => {
      const appointmentHour = new Date(appointment.date).getHours();
      if (appointmentHour >= 8 && appointmentHour <= 20) {
        hourlyAppointments.set(appointmentHour, (hourlyAppointments.get(appointmentHour) || 0) + 1);
      }
    });
    
    // Sortează orele după numărul de programări și ia cel mai aglomerat
    const sortedHours = Array.from(hourlyAppointments.entries())
      .sort((a, b) => b[1] - a[1]);
    
    const peakHour = sortedHours.length > 0 && sortedHours[0][1] > 0 ? {
      hour: `${sortedHours[0][0]}:00 - ${sortedHours[0][0] + 1}:00`,
      count: sortedHours[0][1],
      percentage: todayAppointments.length > 0 ? Math.round((sortedHours[0][1] / todayAppointments.length) * 100) : 0,
      hourNumber: sortedHours[0][0]
    } : null;

    res.json({
      todayStats: {
        appointments: appointmentStats,
        earnings: todayEarnings._sum.totalPrice || 0,
        newClients: newClientsToday,
        salonOccupancyRate,
        estimatedEarnings,
        realizedEarnings: todayEarnings._sum.totalPrice || 0
      },
      trends,
      nextAppointment,
      todayAppointments,
      weeklyTrend,
      topServices,
      clientsInSalon: activeAppointments,
      employeeOccupancy,
      clientDistribution,
      upcomingAppointments,
      peakHour
    });

  } catch (error) {
    console.error('Error getting daily statistics:', error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

// Funcție originală pentru statistici detaliate (va fi mutată la rapoarte)
export const getStatistics = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const { locationId } = req.query;

    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }

    // Calculează perioada bazată pe anul selectat
    const selectedYear = req.query.year === 'all' ? null : parseInt(req.query.year as string);
    
    let startDate: Date;
    let endDate: Date;
    
    if (selectedYear) {
      // Pentru un an specific, filtrăm doar acel an
      startDate = new Date(selectedYear, 0, 1); // 1 ianuarie
      endDate = new Date(selectedYear, 11, 31, 23, 59, 59); // 31 decembrie
    } else {
      // Pentru "toți anii", nu aplicăm filtre de dată
      startDate = new Date(2020, 0, 1); // Un an foarte în urmă
      endDate = new Date(); // Până acum
    }

    // Numărul total de programări
    const totalAppointments = await prisma.appointment.count({
      where: {
        locationId: parseInt(locationId as string),
        createdAt: {
          gte: startDate,
          lt: endDate
        }
      }
    });

    // Numărul total de clienți activi (business-wide)
    const location = await prisma.location.findUnique({
      where: { id: parseInt(locationId as string) },
      select: { businessId: true }
    });
    
    const totalClients = await prisma.client.count({
      where: {
        businessId: location?.businessId,
        createdAt: {
          gte: startDate,
          lt: endDate
        }
      }
    });



    // Venit total în perioada selectată
    const revenueResult = await prisma.earning.aggregate({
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
    const totalRevenue = revenueResult._sum.totalPrice || 0;

    // Încasări vs Cheltuieli pe luni
    const monthlyRevenueData = await prisma.earning.groupBy({
      where: {
        locationId: parseInt(locationId as string),
        date: {
          gte: startDate,
          lt: endDate
        }
      },
      by: ['date'],
      _sum: {
        totalPrice: true
      }
    });

    const monthlyExpenseData = await prisma.expense.groupBy({
      where: {
        locationId: parseInt(locationId as string),
        date: {
          gte: startDate,
          lt: endDate
        }
      },
      by: ['date'],
      _sum: {
        amount: true
      }
    });

    const revenueMap = createMonthlyMap(monthlyRevenueData, '_sum.totalPrice');
    const expenseMap = createMonthlyMap(monthlyExpenseData, '_sum.amount');

    const revenueVsExpenses = processMonthlyData([revenueMap, expenseMap], ['revenue', 'expenses'], selectedYear);

    // Venituri servicii vs produse
    const serviceEarnings = await prisma.earning.groupBy({
      where: {
        locationId: parseInt(locationId as string),
        servicesSection: { not: null },
        date: {
          gte: startDate,
          lt: endDate
        }
      },
      by: ['date'],
      _sum: {
        totalPrice: true
      }
    });

    const productEarnings = await prisma.earning.groupBy({
      where: {
        locationId: parseInt(locationId as string),
        productsSection: { not: null },
        date: {
          gte: startDate,
          lt: endDate
        }
      },
      by: ['date'],
      _sum: {
        totalPrice: true
      }
    });

    const servicesMap = createMonthlyMap(serviceEarnings, '_sum.totalPrice');
    const productsMap = createMonthlyMap(productEarnings, '_sum.totalPrice');

    const serviceVsProductRevenue = processMonthlyData([servicesMap, productsMap], ['services', 'products'], selectedYear);

    // Venituri per angajat - abordare în două pași pentru a evita problemele cu groupBy pe relații
    // 1. Obținem angajații activi din locația curentă
    const activeEmployees = await prisma.employee.findMany({
      where: {
        locationId: parseInt(locationId as string),
        isWorking: true
      }
    });

    const activeEmployeeIds = activeEmployees.map(emp => emp.id);

    // 2. Obținem încasările doar pentru angajații activi
    const employeeRevenueData = await prisma.earning.groupBy({
      where: {
        locationId: parseInt(locationId as string),
        date: {
          gte: startDate,
          lt: endDate
        },
        employeeId: { in: activeEmployeeIds }  // Filtrăm explicit doar angajații activi
      },
      by: ['employeeId'],
      _sum: {
        totalPrice: true
      }
    });

    const employeeRevenue = employeeRevenueData.map(item => {
      const employee = activeEmployees.find(e => e.id === item.employeeId);
      // Acum ar trebui să găsim întotdeauna angajatul pentru că am filtrat deja
      const fullName = employee ? `${employee.firstName} ${employee.lastName}` : 'Angajat Necunoscut';
      const shortName = employee ? `${employee.firstName.charAt(0)}. ${employee.lastName}` : 'N.A.';
      return {
        fullName,
        shortName,
        revenue: item._sum.totalPrice || 0
      };
    }).sort((a, b) => b.revenue - a.revenue);

    // Pierderi din reduceri
    const discountData = await prisma.earning.groupBy({
      where: {
        locationId: parseInt(locationId as string),
        date: {
          gte: startDate,
          lt: endDate
        }
      },
      by: ['date'],
      _sum: {
        discount: true
      }
    });

    const discountMap = new Map<string, number>();
    
    // Pentru discounts, folosim direct forEach pentru că structura este diferită
    discountData.forEach(item => {
      const monthKey = `${new Date(item.date).getFullYear()}-${String(new Date(item.date).getMonth() + 1).padStart(2, '0')}`;
      if (!discountMap.has(monthKey)) {
        discountMap.set(monthKey, 0);
      }
      discountMap.set(monthKey, (discountMap.get(monthKey) || 0) + (item._sum.discount || 0));
    });

    const discountLosses = processMonthlyData([discountMap], ['loss'], selectedYear);

    // Ratio cash vs card
    const cashCardData = await prisma.earning.aggregate({
      where: {
        locationId: parseInt(locationId as string),
        date: {
          gte: startDate,
          lt: endDate
        }
      },
      _sum: {
        cash: true,
        card: true
      }
    });

    const cashCardRatio = [
      { type: 'Cash', value: cashCardData._sum.cash || 0 },
      { type: 'Card', value: cashCardData._sum.card || 0 }
    ];



    // 🗓️ Rata de anulare/neprezentare
    const cancellationRateData = await prisma.appointment.groupBy({
      where: {
        locationId: parseInt(locationId as string),
        createdAt: {
          gte: startDate,
          lt: endDate
        }
      },
      by: ['statusId'],
      _count: {
        id: true
      }
    });

    const statuses = await prisma.appointmentStatus.findMany();

    const totalAppointmentsForRate = cancellationRateData.reduce((sum, item) => sum + item._count.id, 0);
    const cancelledAppointments = cancellationRateData.find(item => {
      const status = statuses.find(s => s.id === item.statusId);
      return status?.name === 'Anulată';
    })?._count.id || 0;
    
    const cancellationRate = totalAppointmentsForRate > 0 ? 
      Math.round((cancelledAppointments / totalAppointmentsForRate) * 100 * 100) / 100 : 0;



    // 📦 Top 3 produse cele mai vândute bazat pe earnings reale
    // Obține toate încasările de produse și produsele din acest location
    const [productEarningsData, allProducts] = await Promise.all([
      prisma.$queryRaw`
        SELECT 
          er."totalPrice",
          er.discount,
          er."productsSection"
        FROM "Earning" er
        WHERE er."locationId" = ${parseInt(locationId as string)}
          AND er."productsSection" IS NOT NULL
          AND er.date >= ${startDate}
          AND er.date < ${endDate}
      ` as unknown as Array<{totalPrice: number, discount: number, productsSection: string}>,
      
      prisma.product.findMany({
        where: {
          locationId: parseInt(locationId as string)
        },
        select: {
          name: true,
          salePrice: true
        }
      })
    ]);

    // Creează un map cu prețurile produselor pentru acces rapid
    const productPrices = new Map<string, number>();
    allProducts.forEach(product => {
      productPrices.set(product.name, product.salePrice);
    });

    // Procesează datele pentru a separa produsele individuale
    const productStats = new Map<string, {revenue: number, timesSold: number}>();
    
    productEarningsData.forEach(earning => {
      const totalEarningPrice = Number(earning.totalPrice) || 0;
      const totalDiscount = Number(earning.discount) || 0;
      
      // Folosește productsSection pentru a obține produsele
      try {
        const productsSection = JSON.parse(earning.productsSection || '[]');
        if (Array.isArray(productsSection)) {
          productsSection.forEach((product: any) => {
            const productName = product.name;
            const quantity = product.quantity || 1;
            const productPrice = productPrices.get(productName) || 0;
            
            const baseRevenue = productPrice * quantity;
            const discountRatio = totalEarningPrice > 0 ? (baseRevenue / totalEarningPrice) : 0;
            const productDiscount = totalDiscount * discountRatio;
            const productRevenue = baseRevenue - productDiscount;
            
            const existing = productStats.get(productName) || {revenue: 0, timesSold: 0};
            productStats.set(productName, {
              revenue: existing.revenue + productRevenue,
              timesSold: existing.timesSold + quantity
            });
          });
        }
      } catch (error) {
        console.error('Error parsing productsSection:', error);
      }
      
    });

    // Sortează și limitează la top 3
    const topProducts = Array.from(productStats.entries())
      .map(([productName, stats]) => ({
        productName,
        revenue: Math.round(stats.revenue * 100) / 100, // Rotunjește la 2 zecimale
        timesSold: stats.timesSold
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 3);



    // 📅 Heatmap programări - distribuția pe zile și ore
    // Obținem toate programările pentru a determina intervalul de ore
    const allAppointmentsForHours = await prisma.appointment.findMany({
      where: {
        locationId: parseInt(locationId as string),
        date: {
          gte: startDate,
          lt: endDate
        }
      },
      select: {
        date: true
      }
    });

    // Determinăm ora cea mai mică și cea mai mare din programările efective
    let startHour = 8; // default
    let endHour = 20; // default
    
    if (allAppointmentsForHours.length > 0) {
      const hours = allAppointmentsForHours.map(app => new Date(app.date).getHours());
      startHour = Math.min(...hours);
      endHour = Math.max(...hours) + 1; // +1 pentru a include și ora finală
    }

    const appointmentHeatmapData = await prisma.appointment.findMany({
      where: {
        locationId: parseInt(locationId as string),
        date: {
          gte: startDate,
          lt: endDate
        }
      },
      select: {
        date: true
      }
    });

    // Procesăm datele pentru heatmap
    const heatmapMatrix: number[][] = [];
    const daysOfWeek = ['Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă', 'Duminică'];
    const hoursCount = endHour - startHour;
    const hoursOfDay = Array.from({ length: hoursCount }, (_, i) => i + startHour);

    // Inițializăm matricea cu 0
    for (let day = 0; day < 7; day++) {
      heatmapMatrix[day] = new Array(hoursCount).fill(0);
    }

    // Populăm matricea cu numărul de programări
    appointmentHeatmapData.forEach(appointment => {
      const appointmentDate = new Date(appointment.date);
      const dayOfWeek = (appointmentDate.getDay() + 6) % 7; // Luni = 0, Duminică = 6
      const hour = appointmentDate.getHours();
      
      if (hour >= startHour && hour < endHour) {
        const hourIndex = hour - startHour;
        heatmapMatrix[dayOfWeek][hourIndex]++;
      }
    });

    const appointmentHeatmap = {
      days: daysOfWeek,
      hours: hoursOfDay.map(h => `${h}:00`),
      data: heatmapMatrix,
      maxValue: Math.max(...heatmapMatrix.flat()),
      startHour,
      endHour
    };

    // Obținem datele business-ului prin locație pentru PDF
    const locationData = await prisma.location.findUnique({
      where: { id: parseInt(locationId as string) },
      include: {
        business: {
          select: {
            name: true
          }
        }
      }
    });
    
    const businessData = locationData ? {
      name: locationData.business.name,
      email: locationData.email,
      phone: locationData.phone
    } : null;

    const result = {
      totalAppointments: convertBigIntToNumber(totalAppointments),
      totalClients: convertBigIntToNumber(totalClients),
      totalRevenue: convertBigIntToNumber(totalRevenue),
      revenueVsExpenses: convertBigIntToNumber(revenueVsExpenses),
      serviceVsProductRevenue: convertBigIntToNumber(serviceVsProductRevenue),
      employeeRevenue: convertBigIntToNumber(employeeRevenue),
      discountLosses: convertBigIntToNumber(discountLosses),
      cashCardRatio: convertBigIntToNumber(cashCardRatio),
      cancellationRate: convertBigIntToNumber(cancellationRate),
      topProducts: convertBigIntToNumber(topProducts),
      appointmentHeatmap: convertBigIntToNumber(appointmentHeatmap),
      businessData: businessData
    };

    res.json(result);
  } catch (error) {
    console.error('Error getting statistics:', error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};
