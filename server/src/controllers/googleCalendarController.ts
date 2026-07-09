import { Request, Response } from "express";
import { google } from "googleapis";
import { getPrismaClient, getBusinessId, getDatabaseInfoFromSubdomain } from "../utils/prismaClient";
import { PrismaClient } from "@prisma/client";

// Configurare OAuth2 pentru utilizatori
const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI
);



// Configurare OAuth2 - nu mai setăm redirect URI fix aici
const createOAuth2Client = (redirectUri: string) => {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    redirectUri
  );
};



// Generează URL-ul de autorizare
export const getAuthUrl = (req: Request, res: Response) => {
  try {
    const { userId } = req.query;
    
    if (!userId) {
      return res.status(400).json({ error: "ID-ul utilizatorului este necesar" });
    }

    // Obține frontend URL-ul de unde vine cererea
    const origin = req.get('origin') || req.get('referer')?.split('/').slice(0, 3).join('/');
    
    if (!origin) {
      return res.status(400).json({ error: "Nu s-a putut determina frontend-ul de origine. Asigură-te că cererea vine de la un frontend valid." });
    }

    // Generează redirect URI pentru server (nu frontend)
    const isProduction = process.env.NODE_ENV === 'production';
    const redirectUri = isProduction 
      ? 'https://axd-aphrodite-server.onrender.com/googleCalendar/callback'
      : 'http://localhost:8080/googleCalendar/callback';

    // Creează OAuth2 client cu redirect URI pentru server
    const oauth2Client = createOAuth2Client(redirectUri);

    const scopes = [
      'https://www.googleapis.com/auth/calendar',
      'https://www.googleapis.com/auth/calendar.events',
      'https://www.googleapis.com/auth/userinfo.email',
      'https://www.googleapis.com/auth/userinfo.profile'
    ];

    // Transmitem atât userId cât și frontend URL prin state
    const stateData = JSON.stringify({ userId, frontendUrl: origin });

    const url = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: scopes,
      prompt: 'consent',
      state: stateData
    });

    res.json({ url });
  } catch (error) {
    res.status(500).json({ error: "Eroare la generarea URL-ului de autorizare" });
  }
};

// Gestionează callback-ul după autorizare
export const handleAuthCallback = async (req: Request, res: Response) => {
  const { code } = req.query;
  const { state } = req.query;

  if (!state) {
    return res.status(400).send(`
      <html>
        <head><title>Eroare de autorizare</title></head>
        <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
          <h1>Eroare de autorizare</h1>
          <p>Parametrii de autorizare lipsesc. Te rugăm să începi din nou procesul de sincronizare cu Google Calendar.</p>
          <p><a href="javascript:window.close()">Închide această fereastră</a></p>
        </body>
      </html>
    `);
  }

  try {
    // Parsează state pentru a obține userId și frontendUrl
    const { userId, frontendUrl } = JSON.parse(state as string);

    if (!userId || !frontendUrl) {
      return res.status(400).send(`
        <html>
          <head><title>Eroare de autorizare</title></head>
          <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
            <h1>Eroare de autorizare</h1>
            <p>Datele de autorizare sunt invalide. Te rugăm să începi din nou procesul de sincronizare cu Google Calendar.</p>
            <p><a href="javascript:window.close()">Închide această fereastră</a></p>
          </body>
        </html>
      `);
    }

    // Folosește același redirect URI ca în getAuthUrl
    const isProduction = process.env.NODE_ENV === 'production';
    const redirectUri = isProduction 
      ? 'https://axd-aphrodite-server.onrender.com/googleCalendar/callback'
      : 'http://localhost:8080/googleCalendar/callback';

    // Creează OAuth2 client cu redirect URI pentru server
    const oauth2Client = createOAuth2Client(redirectUri);

    const { tokens } = await oauth2Client.getToken(code as string);
    oauth2Client.setCredentials(tokens);

    // Încearcă să obțină emailul din contul Google autentificat
    let googleEmail: string | null = null;
    try {
      const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
      const googleUserInfo = await oauth2.userinfo.get();
      googleEmail = googleUserInfo.data.email || null;
    } catch (error) {
      console.warn('Nu s-a putut obține emailul din Google, se va folosi emailul din baza de date:', error);
    }

    // SOLUȚIA: Gestionează atât environment-ul de dezvoltare cât și cel de producție
    let businessId: number;
    let databaseUrl: string;
    let prismaClient: PrismaClient;

    // Verifică dacă este environment de dezvoltare (localhost)
    if (frontendUrl.includes('localhost')) {
      businessId = 1;
      // Pentru dezvoltare, folosește getPrismaClient cu businessId default
      prismaClient = getPrismaClient({ businessId: 1 } as any);
    } else {
      // Pentru producție, extrage subdomeniul
      const domainMatch = frontendUrl.match(/https?:\/\/([^\.]+)\.axd-aphrodite\.com/);
      if (!domainMatch) {
        throw new Error(`Nu s-a putut extrage subdomeniul din frontendUrl: ${frontendUrl}`);
      }
      
      const subdomain = domainMatch[1];

      // Obține database info direct din subdomen
      const dbInfo = await getDatabaseInfoFromSubdomain(subdomain);
      businessId = dbInfo.businessId;
      databaseUrl = dbInfo.databaseUrl;

      // Creează Prisma client direct cu URL-ul corect
      prismaClient = new PrismaClient({
        datasources: { db: { url: databaseUrl } }
      });
    }

    // Verifică că utilizatorul din state există în baza de date și obține emailul fallback
    const user = await prismaClient.user.findUnique({
      where: { id: parseInt(userId) },
      include: { 
        employee: {
          select: { email: true }
        }
      }
    });

    if (!user) {
      throw new Error(`Nu s-a putut găsi utilizatorul cu ID-ul ${userId}`);
    }

    // Folosește emailul Google dacă este disponibil, altfel folosește emailul din baza de date
    // Folosim calendarul principal al utilizatorului în loc să creăm unul nou
    const calendarId = 'primary';

    // Salvează sau actualizează configurația în baza de date
    await prismaClient.googleCalendar.upsert({
      where: { userId: parseInt(userId) },
      update: { 
        tokens: JSON.stringify(tokens),
        calendarId,
        syncEnabled: true
      },
      create: { 
        userId: parseInt(userId),
        tokens: JSON.stringify(tokens),
        calendarId,
        syncEnabled: true
      }
    });

    // Setăm businessId în request pentru sincronizare
    (req as any).businessId = businessId;
    
    // Sincronizează programările imediat
    await syncAppointmentsToCalendar(req, parseInt(userId), prismaClient);

    // Închide conexiunea Prisma
    await prismaClient.$disconnect();

    // Redirecționează către frontend-ul de origine
    res.redirect(`${frontendUrl}/appointments?googleCalendarSuccess=true`);
  } catch (error) {
    // În caz de eroare, încearcă să parsezi state pentru frontendUrl
    try {
      const { frontendUrl } = JSON.parse(state as string);
      res.redirect(`${frontendUrl}/appointments?googleCalendarError=true`);
    } catch (parseError) {
      // Returnează o pagină de eroare în loc să redirecționezi
      res.status(500).send(`
        <html>
          <head><title>Eroare de autorizare</title></head>
          <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
            <h1>Eroare de autorizare</h1>
            <p>A apărut o eroare la procesarea autorizării Google Calendar. Te rugăm să încerci din nou.</p>
            <p><a href="javascript:window.close()">Închide această fereastră</a></p>
          </body>
        </html>
      `);
    }
  }
};

// Sincronizează toate programările cu Google Calendar
export const syncAppointments = async (req: Request, res: Response) => {
  const { userId } = req.query;
  
  if (!userId) {
    return res.status(400).json({ error: "ID-ul utilizatorului este necesar" });
  }
  
  try {
    await syncAppointmentsToCalendar(req, parseInt(userId as string));
    res.json({ success: true, message: "Programările au fost sincronizate cu succes" });
  } catch (error) {
    res.status(500).json({ error: "Eroare la sincronizarea programărilor" });
  }
};

// Verifică starea sincronizării
export const getSyncStatus = async (req: Request, res: Response) => {
  const { userId } = req.query;
  
  if (!userId) {
    return res.status(400).json({ error: "ID-ul utilizatorului este necesar" });
  }
  
  try {
    const prisma = getPrismaClient(req);
    const googleCalendar = await prisma.googleCalendar.findUnique({
      where: { userId: parseInt(userId as string) }
    });


    res.json({ 
      syncEnabled: googleCalendar ? googleCalendar.syncEnabled : false 
    });
  } catch (error) {
    res.status(500).json({ error: "Eroare la verificarea stării sincronizării" });
  }
};

// Dezactivează sincronizarea și șterge evenimentele Aphrodite din calendarul principal
export const disableSync = async (req: Request, res: Response) => {
  const { userId } = req.query;
  
  if (!userId) {
    return res.status(400).json({ error: "ID-ul utilizatorului este necesar" });
  }
  
  const userIdNum = parseInt(userId as string);
  
  try {
    const prisma = getPrismaClient(req);
    // Verifică dacă există configurație pentru acest utilizator
    const googleCalendar = await prisma.googleCalendar.findUnique({
      where: { userId: userIdNum }
    });

    if (!googleCalendar || !googleCalendar.syncEnabled) {

      return res.status(400).json({ error: "Sincronizarea cu Google Calendar nu este activată" });
    }

    // Șterge doar evenimentele create de Aphrodite din calendarul principal
    if (googleCalendar.calendarId) {
      try {
        // Folosește token-urile OAuth ale utilizatorului pentru a șterge evenimentele
        const tokens = JSON.parse(googleCalendar.tokens);
        const userOAuth2Client = new google.auth.OAuth2(
          process.env.GOOGLE_CLIENT_ID,
          process.env.GOOGLE_CLIENT_SECRET,
          process.env.GOOGLE_REDIRECT_URI
        );
        userOAuth2Client.setCredentials(tokens);
        
        const calendar = google.calendar({ version: 'v3', auth: userOAuth2Client });
        
        // Șterge doar evenimentele create de Aphrodite
        const events = await calendar.events.list({
          calendarId: googleCalendar.calendarId
        });

        if (events.data.items && events.data.items.length > 0) {
          for (const event of events.data.items) {
            if (event.id && event.extendedProperties?.private?.source === 'Aphrodite') {
              await calendar.events.delete({
                calendarId: googleCalendar.calendarId,
                eventId: event.id
              });
            }
          }
        }
      } catch (error) {
        console.error('Eroare la ștergerea evenimentelor Aphrodite:', error);
        // Continuăm chiar dacă ștergerea eșuează
      }
    }

    // Dezactivează sincronizarea
    await prisma.googleCalendar.update({
      where: { userId: userIdNum },
      data: { syncEnabled: false }
    });


    res.json({ success: true, message: "Sincronizarea a fost dezactivată cu succes" });
  } catch (error) {
    res.status(500).json({ error: "Eroare la dezactivarea sincronizării" });
  }
};

// Funcție pentru sincronizarea programărilor
const syncAppointmentsToCalendar = async (req: Request, userId: number, prismaClient?: PrismaClient) => {
  // Folosește client-ul furnizat sau creează unul nou
  const prisma = prismaClient || getPrismaClient(req);
  
  // Obține configurația Google Calendar pentru utilizator
  const googleCalendar = await prisma.googleCalendar.findUnique({
    where: { userId }
  });

  if (!googleCalendar || !googleCalendar.syncEnabled || !googleCalendar.calendarId) {
    return;
  }

  try {
    // Folosește token-urile OAuth ale utilizatorului pentru a crea evenimente în calendarul principal
    const tokens = JSON.parse(googleCalendar.tokens);
    const userOAuth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.GOOGLE_REDIRECT_URI
    );
    userOAuth2Client.setCredentials(tokens);
    
    const calendar = google.calendar({ version: 'v3', auth: userOAuth2Client });

    // Obține informațiile utilizatorului pentru a determina tipul de angajat
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        employee: {
          include: {
            employeeType: true
          }
        }
      }
    });

    if (!user || !user.employee) {
      throw new Error('Utilizatorul nu are un angajat asociat');
    }

    // Obține toate programările pentru business-ul curent
    const businessId = getBusinessId(req);
    
    // Determină filtrul în funcție de tipul de angajat
    let appointmentFilter: any = {
      location: { businessId: businessId }  // Filtrare prin relația cu location
    };
    
    // Dacă utilizatorul este specialist, sincronizează doar programările lui
    // Pentru Administrator, Manager, Recepționist - sincronizează toate programările business-ului
    if (user.employee.employeeType.name === 'Specialist') {
      appointmentFilter.employeeId = user.employee.id;
      console.log(`Sincronizare Google Calendar pentru specialist ${user.employee.firstName} ${user.employee.lastName} - doar programările proprii`);
    } else {
      console.log(`Sincronizare Google Calendar pentru ${user.employee.employeeType.name} ${user.employee.firstName} ${user.employee.lastName} - toate programările business-ului`);
    }

    const appointments = await prisma.appointment.findMany({
      where: appointmentFilter,
      include: {
        client: true,
        employee: true,
        status: true,
        appointmentServices: {
          include: {
            service: true
          }
        }
      }
    });

    // Șterge doar evenimentele create de Aphrodite din calendar
    try {
      const events = await calendar.events.list({
        calendarId: googleCalendar.calendarId
      });

      if (events.data.items && events.data.items.length > 0) {
        for (const event of events.data.items) {
          if (event.id && event.extendedProperties?.private?.source === 'Aphrodite') {
            await calendar.events.delete({
              calendarId: googleCalendar.calendarId,
              eventId: event.id
            });
          }
        }
      }
    } catch (error) {
    }

    // Adaugă programările ca evenimente în calendar (cu service account = read-only pentru utilizator)
    for (let i = 0; i < appointments.length; i++) {
      const appointment = appointments[i];

      const startTime = new Date(appointment.date);
      const endTime = new Date(startTime.getTime() + appointment.duration * 60000);

      const services = appointment.appointmentServices.map((as: any) => as.service.name).join(', ');
      
      try {
        await calendar.events.insert({
          calendarId: googleCalendar.calendarId,
          requestBody: {
            summary: `${appointment.client.firstName} ${appointment.client.lastName}`,
            description: `Programare Aphrodite\n\n` +
                        `Client: ${appointment.client.firstName} ${appointment.client.lastName}\n` +
                        `Servicii: ${services}\n` +
                        `Angajat: ${appointment.employee.firstName} ${appointment.employee.lastName}\n` +
                        `Preț: ${appointment.price} lei\n` +
                        `Status: ${appointment.status.name}\n\n` +
                        `Programare sincronizată automat cu aplicația Aphrodite`,
            start: {
              dateTime: startTime.toISOString(),
              timeZone: 'Europe/Bucharest'
            },
            end: {
              dateTime: endTime.toISOString(),
              timeZone: 'Europe/Bucharest'
            },
            colorId: appointment.statusId === 1 ? '9' : 
                    appointment.statusId === 2 ? '10' : 
                    appointment.statusId === 3 ? '11' : '0',
            // Previne mutarea prin drag & drop - exact ca Calendly
            locked: true,
            // Proprietăți pentru identificare
            extendedProperties: {
              private: {
                'source': 'Aphrodite',
                'appointmentId': appointment.id.toString()
              }
            }
          }
        });
      } catch (eventError) {
      }
    }
    
  } catch (error) {
    throw error;
  }
};

// Funcție pentru sincronizarea programărilor după modificări
export const syncAppointmentsAfterChange = async (req: Request) => {
  try {
    const prisma = getPrismaClient(req);
    // Obține toți utilizatorii care au sincronizarea activată
    const activeUsers = await prisma.googleCalendar.findMany({
      where: { syncEnabled: true }
    });


    
    // Sincronizează pentru fiecare utilizator
    for (const user of activeUsers) {
      await syncAppointmentsToCalendar(req, user.userId, prisma);
    }
  } catch (error) {
  }
};

export const getGoogleCalendarSettings = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    const userId = parseInt(req.params.userId);

    // Verifică că utilizatorul aparține business-ului corect
    const user = await prisma.user.findFirst({
      where: {
        id: userId,
        employee: {
          OR: [
            { location: { businessId: businessId } },  // Angajați cu locație specifică
            { locationId: null }                       // Administratori fără locație
          ]
        }
      },
      include: {
        googleCalendar: true
      }
    });

    if (!user) {

      return res.status(404).json({ message: "User not found in this business" });
    }


    res.json(user.googleCalendar);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const generateAuthUrl = async (req: Request, res: Response) => {
  try {
    const scopes = [
      'https://www.googleapis.com/auth/calendar',
      'https://www.googleapis.com/auth/calendar.events'
    ];

    const authUrl = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: scopes,
      prompt: 'consent'
    });

    res.json({ authUrl });
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const handleGoogleCallback = async (req: Request, res: Response) => {
  try {
    const { code, userId } = req.body;
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);

    // Verifică că utilizatorul aparține business-ului corect
    const user = await prisma.user.findFirst({
      where: {
        id: parseInt(userId),
        employee: {
          OR: [
            { location: { businessId: businessId } },  // Angajați cu locație specifică
            { locationId: null }                       // Administratori fără locație
          ]
        }
      }
    });

    if (!user) {

      return res.status(404).json({ message: "User not found in this business" });
    }

    const { tokens } = await oauth2Client.getToken(code);
    oauth2Client.setCredentials(tokens);

    // Salvează token-urile în baza de date
    const existingGoogleCalendar = await prisma.googleCalendar.findUnique({
      where: { userId: parseInt(userId) }
    });

    if (existingGoogleCalendar) {
      await prisma.googleCalendar.update({
        where: { userId: parseInt(userId) },
        data: {
          tokens: JSON.stringify(tokens),
          calendarId: 'primary',
          syncEnabled: true
        }
      });
    } else {
      await prisma.googleCalendar.create({
        data: {
          userId: parseInt(userId),
          tokens: JSON.stringify(tokens),
          calendarId: 'primary',
          syncEnabled: true
        }
      });
    }


    res.json({ message: "Google Calendar connected successfully" });
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const toggleSync = async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const { syncEnabled } = req.body;
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);

    // Verifică că utilizatorul aparține business-ului corect
    const user = await prisma.user.findFirst({
      where: {
        id: parseInt(userId),
        employee: {
          OR: [
            { location: { businessId: businessId } },  // Angajați cu locație specifică
            { locationId: null }                       // Administratori fără locație
          ]
        }
      }
    });

    if (!user) {

      return res.status(404).json({ message: "User not found in this business" });
    }

    const updatedSettings = await prisma.googleCalendar.upsert({
      where: { userId: parseInt(userId) },
      create: {
        userId: parseInt(userId),
        tokens: '',
        syncEnabled: syncEnabled
      },
      update: {
        syncEnabled: syncEnabled
      }
    });


    res.json(updatedSettings);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const disconnectGoogleCalendar = async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);

    // Verifică că utilizatorul aparține business-ului corect
    const user = await prisma.user.findFirst({
      where: {
        id: parseInt(userId),
        employee: {
          OR: [
            { location: { businessId: businessId } },  // Angajați cu locație specifică
            { locationId: null }                       // Administratori fără locație
          ]
        }
      }
    });

    if (!user) {

      return res.status(404).json({ message: "User not found in this business" });
    }

    await prisma.googleCalendar.delete({
      where: { userId: parseInt(userId) }
    });


    res.json({ message: "Google Calendar disconnected successfully" });
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};


