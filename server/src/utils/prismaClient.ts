import { PrismaClient } from "@prisma/client";
import { Request } from "express";

// Funcție pentru a obține URL-ul bazei de date pe baza domeniului
function getDatabaseUrl(req?: Request): string {
  // Dacă nu avem request (de ex. cron jobs), folosim default DEV
  if (!req || !req.headers) {
    const devUrl = process.env.DATABASE_URL_DEV;
    if (!devUrl) {
      throw new Error('DATABASE_URL_DEV nu este setat în variabilele de mediu');
    }
    return devUrl;
  }
  
  const origin = req.headers.origin || '';
  const host = req.headers.host || '';
  
  // Pentru dezvoltare locală (folosim DEV)
  if (origin.includes('localhost') || host.includes('localhost')) {
    const devUrl = process.env.DATABASE_URL_DEV;
    if (!devUrl) {
      throw new Error('DATABASE_URL_DEV nu este setat în variabilele de mediu');
    }
    return devUrl;
  }
  
  // Pentru subdomeniul de dezvoltare (folosim DEV)
  if (
    origin.includes('dev.axd-aphrodite.com') || host.includes('dev.axd-aphrodite.com')
  ) {
    const devUrl = process.env.DATABASE_URL_DEV;
    if (!devUrl) {
      throw new Error('DATABASE_URL_DEV nu este setat în variabilele de mediu');
    }
    return devUrl;
  }
  
  // Pentru orice alt subdomeniu de producție (magic, isidor, xyz, etc.) - folosim PROD
  if (
    (origin.includes('.axd-aphrodite.com') && !origin.includes('dev')) ||
    (host.includes('.axd-aphrodite.com') && !host.includes('dev'))
  ) {
    const prodUrl = process.env.DATABASE_URL_PROD;
    if (!prodUrl) {
      throw new Error('DATABASE_URL_PROD nu este setat în variabilele de mediu');
    }
    return prodUrl;
  }
  
  // Pentru domenii necunoscute - EROARE STRICTĂ
  throw new Error(`Domeniu necunoscut: ${origin || host}.`);
}

// Map pentru a stoca instanțele Prisma pe baza URL-ului
const prismaInstances = new Map<string, PrismaClient>();

// Funcție helper pentru a găsi businessId direct din baza de date
async function findBusinessIdInDatabase(subdomain: string, databaseUrl: string): Promise<number | null> {
  try {
    const client = createOptimizedPrismaClient(databaseUrl);
    
    const business = await client.business.findUnique({
      where: { subdomain },
      select: { id: true }
    });
    
    await client.$disconnect();
    return business ? business.id : null;
  } catch (error) {
    console.error(`Eroare la căutarea business-ului în ${databaseUrl}:`, error);
    return null;
  }
}

// Funcție pentru crearea unei instanțe Prisma optimizate
function createOptimizedPrismaClient(databaseUrl: string): PrismaClient {
  return new PrismaClient({
    datasources: {
      db: {
        url: databaseUrl,
      },
    },
    // Configurare optimizată pentru connection pooling
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    transactionOptions: {
      maxWait: 5000,    // Maxim 5 secunde wait pentru tranzacții
      timeout: 10000,   // Timeout 10 secunde pentru tranzacții
    },
    // Optimizare pentru connection pooling
    errorFormat: 'minimal',
  });
}

// Funcție pentru a obține businessId din subdomain
export async function getBusinessIdFromSubdomain(subdomain: string): Promise<number> {
  const devUrl = process.env.DATABASE_URL_DEV;
  const prodUrl = process.env.DATABASE_URL_PROD;
  
  // Pentru subdomeniul DEV → caută DOAR în DEV
  if (['dev'].includes(subdomain)) {
    if (!devUrl) {
      throw new Error('DATABASE_URL_DEV nu este setat pentru subdomeniul de dezvoltare');
    }
    const businessId = await findBusinessIdInDatabase(subdomain, devUrl);
    if (businessId) {
      return businessId;
    }
    throw new Error(`Subdomeniul '${subdomain}' nu a fost găsit în baza de date DEV`);
  }
  
  // Pentru orice alt subdomain → caută DOAR în PROD
  if (!prodUrl) {
    throw new Error('DATABASE_URL_PROD nu este setat pentru subdomeniul de producție');
  }
  const businessId = await findBusinessIdInDatabase(subdomain, prodUrl);
  if (businessId) {
    return businessId;
  }
  throw new Error(`Subdomeniul '${subdomain}' nu a fost găsit în baza de date PROD`);
}

// Funcție pentru a obține database URL și businessId din subdomain
export async function getDatabaseInfoFromSubdomain(subdomain: string): Promise<{ databaseUrl: string, businessId: number }> {
  const devUrl = process.env.DATABASE_URL_DEV;
  const prodUrl = process.env.DATABASE_URL_PROD;
  
  // Pentru subdomeniul DEV → caută DOAR în DEV
  if (['dev'].includes(subdomain)) {
    if (!devUrl) {
      throw new Error('DATABASE_URL_DEV nu este setat pentru subdomeniul de dezvoltare');
    }
    const businessId = await findBusinessIdInDatabase(subdomain, devUrl);
    if (businessId) {
      return { databaseUrl: devUrl, businessId };
    }
    throw new Error(`Subdomeniul '${subdomain}' nu a fost găsit în baza de date DEV`);
  }
  
  // Pentru orice alt subdomain → caută DOAR în PROD
  if (!prodUrl) {
    throw new Error('DATABASE_URL_PROD nu este setat pentru subdomeniul de producție');
  }
  const businessId = await findBusinessIdInDatabase(subdomain, prodUrl);
  if (businessId) {
    return { databaseUrl: prodUrl, businessId };
  }
  throw new Error(`Subdomeniul '${subdomain}' nu a fost găsit în baza de date PROD`);
}

export function getPrismaClient(req?: Request) {
  const databaseUrl = getDatabaseUrl(req);
  
  if (!prismaInstances.has(databaseUrl)) {
    const client = createOptimizedPrismaClient(databaseUrl);
    prismaInstances.set(databaseUrl, client);
  }
  
  return prismaInstances.get(databaseUrl)!;
}

// Instanță default pentru backwards compatibility (folosește DEV)
export const prisma = createOptimizedPrismaClient(
  process.env.DATABASE_URL_DEV || 'postgresql://placeholder'
);

// Funcție pentru a obține clientul Prisma pentru mediul curent (pentru cron jobs)
// Detectează automat dacă suntem în DEV sau PROD și returnează clientul corespunzător
export async function getAllPrismaClients(): Promise<PrismaClient[]> {
  const clients: PrismaClient[] = [];
  
  // Detectăm mediul prin variabilele de mediu
  const isProduction = process.env.NODE_ENV === 'production' || 
                      process.env.ENVIRONMENT === 'production' ||
                      process.env.DATABASE_URL_PROD && !process.env.DATABASE_URL_DEV;
  
  if (isProduction) {
    // MEDIUL PROD - folosește doar DATABASE_URL_PROD
    const prodUrl = process.env.DATABASE_URL_PROD;
    if (!prodUrl) {
      return clients;
    }
    
    try {
      if (!prismaInstances.has(prodUrl)) {
        const prodClient = createOptimizedPrismaClient(prodUrl);
        prismaInstances.set(prodUrl, prodClient);
      }
      
      const prodClient = prismaInstances.get(prodUrl)!;
      try {
        await prodClient.$queryRaw`SELECT 1`;
        clients.push(prodClient);
      } catch (testError) {
        // Conexiunea PROD nu funcționează
      }
    } catch (error) {
      // Eroare la crearea clientului pentru PROD
    }
  } else {
    // MEDIUL DEV - folosește doar DATABASE_URL_DEV
    const devUrl = process.env.DATABASE_URL_DEV;
    if (!devUrl) {
      return clients;
    }
    
    try {
      if (!prismaInstances.has(devUrl)) {
        const devClient = createOptimizedPrismaClient(devUrl);
        prismaInstances.set(devUrl, devClient);
      }
      
      const devClient = prismaInstances.get(devUrl)!;
      try {
        await devClient.$queryRaw`SELECT 1`;
        clients.push(devClient);
      } catch (testError) {
        // Conexiunea DEV nu funcționează
      }
    } catch (error) {
      // Eroare la crearea clientului pentru DEV
    }
  }
  
  return clients;
}

// Funcție helper pentru a obține businessId din request
export function getBusinessId(req: Request): number {
  return (req as any).businessId;
}

// Funcție helper pentru a obține locationIds pentru un business
async function getLocationIdsForBusiness(prismaClient: any, businessId: number): Promise<number[]> {
  const locations = await prismaClient.location.findMany({
    where: { businessId },
    select: { id: true }
  });
  return locations.map(location => location.id);
}

// Funcții helper pentru query-uri filtrate pe businessId și locationId
export function getBusinessFilteredPrisma(req: Request) {
  if (!req) {
    throw new Error('Request object is required for business-filtered queries');
  }
  const businessId = getBusinessId(req);
  const prismaClient = getPrismaClient(req);
  
  return {
    // Employees filtrate pe locationId (inclusiv administratorii cu locationId null)
    employee: {
      findMany: async (args: any = {}) => {
        const locationIds = await getLocationIdsForBusiness(prismaClient, businessId);
        return prismaClient.employee.findMany({
          ...args,
          where: {
            ...args.where,
            OR: [
              { locationId: { in: locationIds } }, // Employees din locațiile business-ului
              { locationId: null, employeeType: { name: "Administrator" } } // Administratori fără locație specifică
            ]
          }
        });
      },
      findUnique: (args: any) => {
        return prismaClient.employee.findUnique(args);
      },
      findFirst: async (args: any = {}) => {
        const locationIds = await getLocationIdsForBusiness(prismaClient, businessId);
        return prismaClient.employee.findFirst({
          ...args,
          where: {
            ...args.where,
            OR: [
              { locationId: { in: locationIds } },
              { locationId: null, employeeType: { name: "Administrator" } }
            ]
          }
        });
      },
      create: (args: any) => {
        // Pentru create, utilizatorul trebuie să specifice explicit locationId sau null
        return prismaClient.employee.create(args);
      },
      update: (args: any) => {
        return prismaClient.employee.update(args);
      },
      delete: (args: any) => {
        return prismaClient.employee.delete(args);
      }
    },

    // Clients filtrate pe businessId (nu au locationId)
    client: {
      findMany: async (args: any = {}) => {
        return prismaClient.client.findMany({
          ...args,
          where: {
            ...args.where,
            businessId: businessId
          }
        });
      },
      findUnique: (args: any) => {
        return prismaClient.client.findUnique(args);
      },
      findFirst: async (args: any = {}) => {
        return prismaClient.client.findFirst({
          ...args,
          where: {
            ...args.where,
            businessId: businessId
          }
        });
      },
      create: (args: any) => {
        // Pentru create, utilizatorul trebuie să specifice explicit businessId
        return prismaClient.client.create(args);
      },
      update: (args: any) => {
        return prismaClient.client.update(args);
      },
      delete: (args: any) => {
        return prismaClient.client.delete(args);
      }
    },

    // Products filtrate pe locationId
    product: {
      findMany: async (args: any = {}) => {
        const locationIds = await getLocationIdsForBusiness(prismaClient, businessId);
        return prismaClient.product.findMany({
          ...args,
          where: {
            ...args.where,
            locationId: { in: locationIds }
          }
        });
      },
      findUnique: (args: any) => {
        return prismaClient.product.findUnique(args);
      },
      findFirst: async (args: any = {}) => {
        const locationIds = await getLocationIdsForBusiness(prismaClient, businessId);
        return prismaClient.product.findFirst({
          ...args,
          where: {
            ...args.where,
            locationId: { in: locationIds }
          }
        });
      },
      create: (args: any) => {
        // Pentru create, utilizatorul trebuie să specifice explicit locationId
        return prismaClient.product.create(args);
      },
      update: (args: any) => {
        return prismaClient.product.update(args);
      },
      delete: (args: any) => {
        return prismaClient.product.delete(args);
      }
    },

    // Services filtrate pe locationId
    service: {
      findMany: async (args: any = {}) => {
        const locationIds = await getLocationIdsForBusiness(prismaClient, businessId);
        return prismaClient.service.findMany({
          ...args,
          where: {
            ...args.where,
            locationId: { in: locationIds }
          }
        });
      },
      findUnique: (args: any) => {
        return prismaClient.service.findUnique(args);
      },
      findFirst: async (args: any = {}) => {
        const locationIds = await getLocationIdsForBusiness(prismaClient, businessId);
        return prismaClient.service.findFirst({
          ...args,
          where: {
            ...args.where,
            locationId: { in: locationIds }
          }
        });
      },
      create: (args: any) => {
        // Pentru create, utilizatorul trebuie să specifice explicit locationId
        return prismaClient.service.create(args);
      },
      update: (args: any) => {
        return prismaClient.service.update(args);
      },
      delete: (args: any) => {
        return prismaClient.service.delete(args);
      }
    },

    // Appointments filtrate pe locationId
    appointment: {
      findMany: async (args: any = {}) => {
        const locationIds = await getLocationIdsForBusiness(prismaClient, businessId);
        return prismaClient.appointment.findMany({
          ...args,
          where: {
            ...args.where,
            locationId: { in: locationIds }
          }
        });
      },
      findUnique: (args: any) => {
        return prismaClient.appointment.findUnique(args);
      },
      findFirst: async (args: any = {}) => {
        const locationIds = await getLocationIdsForBusiness(prismaClient, businessId);
        return prismaClient.appointment.findFirst({
          ...args,
          where: {
            ...args.where,
            locationId: { in: locationIds }
          }
        });
      },
      create: (args: any) => {
        // Pentru create, utilizatorul trebuie să specifice explicit locationId
        return prismaClient.appointment.create(args);
      },
      update: (args: any) => {
        return prismaClient.appointment.update(args);
      },
      delete: (args: any) => {
        return prismaClient.appointment.delete(args);
      }
    },

    // Earnings filtrate pe locationId
    earning: {
      findMany: async (args: any = {}) => {
        const locationIds = await getLocationIdsForBusiness(prismaClient, businessId);
        return prismaClient.earning.findMany({
          ...args,
          where: {
            ...args.where,
            locationId: { in: locationIds }
          }
        });
      },
      findUnique: (args: any) => {
        return prismaClient.earning.findUnique(args);
      },
      findFirst: async (args: any = {}) => {
        const locationIds = await getLocationIdsForBusiness(prismaClient, businessId);
        return prismaClient.earning.findFirst({
          ...args,
          where: {
            ...args.where,
            locationId: { in: locationIds }
          }
        });
      },
      create: (args: any) => {
        // Pentru create, utilizatorul trebuie să specifice explicit locationId
        return prismaClient.earning.create(args);
      },
      update: (args: any) => {
        return prismaClient.earning.update(args);
      },
      delete: (args: any) => {
        return prismaClient.earning.delete(args);
      }
    },

    // Groups filtrate pe businessId
    group: {
      findMany: (args: any = {}) => {
        return prismaClient.group.findMany({
          ...args,
          where: {
            ...args.where,
            businessId: businessId
          }
        });
      },
      findUnique: (args: any) => {
        return prismaClient.group.findUnique(args);
      },
      findFirst: (args: any = {}) => {
        return prismaClient.group.findFirst({
          ...args,
          where: {
            ...args.where,
            businessId: businessId
          }
        });
      },
      create: (args: any) => {
        return prismaClient.group.create({
          ...args,
          data: {
            ...args.data,
            businessId: businessId
          }
        });
      },
      update: (args: any) => {
        return prismaClient.group.update(args);
      },
      delete: (args: any) => {
        return prismaClient.group.delete(args);
      }
    },

    // Schedule filtrate pe locationId
    schedule: {
      findMany: async (args: any = {}) => {
        const locationIds = await getLocationIdsForBusiness(prismaClient, businessId);
        return prismaClient.schedule.findMany({
          ...args,
          where: {
            ...args.where,
            locationId: { in: locationIds }
          }
        });
      },
      findUnique: (args: any) => {
        return prismaClient.schedule.findUnique(args);
      },
      findFirst: async (args: any = {}) => {
        const locationIds = await getLocationIdsForBusiness(prismaClient, businessId);
        return prismaClient.schedule.findFirst({
          ...args,
          where: {
            ...args.where,
            locationId: { in: locationIds }
          }
        });
      },
      create: (args: any) => {
        // Pentru create, utilizatorul trebuie să specifice explicit locationId
        return prismaClient.schedule.create(args);
      },
      update: (args: any) => {
        return prismaClient.schedule.update(args);
      },
      delete: (args: any) => {
        return prismaClient.schedule.delete(args);
      }
    },

    // Expenses filtrate pe locationId
    expense: {
      findMany: async (args: any = {}) => {
        const locationIds = await getLocationIdsForBusiness(prismaClient, businessId);
        return prismaClient.expense.findMany({
          ...args,
          where: {
            ...args.where,
            locationId: { in: locationIds }
          }
        });
      },
      findUnique: (args: any) => {
        return prismaClient.expense.findUnique(args);
      },
      findFirst: async (args: any = {}) => {
        const locationIds = await getLocationIdsForBusiness(prismaClient, businessId);
        return prismaClient.expense.findFirst({
          ...args,
          where: {
            ...args.where,
            locationId: { in: locationIds }
          }
        });
      },
      create: (args: any) => {
        // Pentru create, utilizatorul trebuie să specifice explicit locationId
        return prismaClient.expense.create(args);
      },
      update: (args: any) => {
        return prismaClient.expense.update(args);
      },
      delete: (args: any) => {
        return prismaClient.expense.delete(args);
      },
      aggregate: async (args: any = {}) => {
        const locationIds = await getLocationIdsForBusiness(prismaClient, businessId);
        return prismaClient.expense.aggregate({
          ...args,
          where: {
            ...args.where,
            locationId: { in: locationIds }
          }
        });
      },
      groupBy: async (args: any = {}) => {
        const locationIds = await getLocationIdsForBusiness(prismaClient, businessId);
        return prismaClient.expense.groupBy({
          ...args,
          where: {
            ...args.where,
            locationId: { in: locationIds }
          }
        });
      }
    },

    // Pentru entitățile care nu depind de business (enum-uri, etc.)
    // folosim prisma-ul corespunzător
    clientType: prismaClient.clientType,
    employeeType: prismaClient.employeeType,

    serviceType: prismaClient.serviceType,
    earningType: prismaClient.earningType,
    expenseType: prismaClient.expenseType,
    appointmentStatus: prismaClient.appointmentStatus,
    notificationType: prismaClient.notificationType,
    permissionType: prismaClient.permissionType,
    permission: prismaClient.permission,
    user: prismaClient.user,
    notification: prismaClient.notification,
    googleCalendar: prismaClient.googleCalendar,
    serviceProducts: prismaClient.serviceProducts,
    appointmentServices: prismaClient.appointmentServices,
    groupPermissions: prismaClient.groupPermissions,
    employeeServices: prismaClient.employeeServices,
    business: prismaClient.business,
    
    // Funcții Prisma generice (fără disconnect - se gestionează automat)
    $executeRaw: prismaClient.$executeRaw.bind(prismaClient),
    $executeRawUnsafe: prismaClient.$executeRawUnsafe.bind(prismaClient),
    $queryRaw: prismaClient.$queryRaw.bind(prismaClient),
    $queryRawUnsafe: prismaClient.$queryRawUnsafe.bind(prismaClient),
    $transaction: prismaClient.$transaction.bind(prismaClient)
  };
}

// Funcție helper pentru retry în caz de eroare temporară
export async function retryOperation<T>(
  operation: () => Promise<T>,
  maxRetries: number = 3,
  delay: number = 1000
): Promise<T> {
  let lastError: any;
  
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error: any) {
      lastError = error;
      
      // Nu retry pentru erori de validare sau business logic
      if (error.code && (
        error.code === 'P2002' || // Unique constraint violation
        error.code === 'P2025' || // Record not found
        error.code === 'P2003'    // Foreign key violation
      )) {
        throw error;
      }
      
      // Pentru ultima încercare, aruncă eroarea
      if (attempt === maxRetries - 1) {
        break;
      }
      
      // Așteaptă înainte de următoarea încercare
      await new Promise(resolve => setTimeout(resolve, delay * (attempt + 1)));
    }
  }
  
  throw lastError;
}

// Funcție helper pentru detectarea mediului curent
export function getCurrentEnvironment(): 'DEV' | 'PROD' {
  const isProduction = process.env.NODE_ENV === 'production' || 
                      process.env.ENVIRONMENT === 'production' ||
                      (process.env.DATABASE_URL_PROD && !process.env.DATABASE_URL_DEV);
  
  return isProduction ? 'PROD' : 'DEV';
}

// Funcție helper pentru a obține clientul Prisma pentru mediul curent (fără request)
export function getCurrentEnvironmentPrismaClient(): PrismaClient {
  const environment = getCurrentEnvironment();
  
  if (environment === 'PROD') {
    const prodUrl = process.env.DATABASE_URL_PROD;
    if (!prodUrl) {
      throw new Error('DATABASE_URL_PROD nu este setat în mediul de producție');
    }
    
    if (!prismaInstances.has(prodUrl)) {
      const prodClient = createOptimizedPrismaClient(prodUrl);
      prismaInstances.set(prodUrl, prodClient);
    }
    
    return prismaInstances.get(prodUrl)!;
  } else {
    const devUrl = process.env.DATABASE_URL_DEV;
    if (!devUrl) {
      throw new Error('DATABASE_URL_DEV nu este setat în mediul de dezvoltare');
    }
    
    if (!prismaInstances.has(devUrl)) {
      const devClient = createOptimizedPrismaClient(devUrl);
      prismaInstances.set(devUrl, devClient);
    }
    
    return prismaInstances.get(devUrl)!;
  }
}

// Funcție pentru curățarea conexiunilor la închiderea aplicației
export async function gracefulShutdown() {
  const disconnectPromises = Array.from(prismaInstances.values()).map(async (client) => {
    try {
      await client.$disconnect();
    } catch (error) {
      // Conexiunea nu s-a putut închide
    }
  });
  
  await Promise.allSettled(disconnectPromises);
  prismaInstances.clear();
} 