import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import http from "http";
import { Server } from "socket.io";
import micromatch from "micromatch";
import userRoutes from "../src/routes/userRoutes";
import dashboardRoutes from "../src/routes/dashboardRoutes";
import serviceRoutes from "../src/routes/serviceRoutes";
import appointmentRoutes from "../src/routes/appointmentRoutes";
import productRoutes from "../src/routes/productRoutes";
import earningRoutes from "../src/routes/earningRoutes";
import clientRoutes from "../src/routes/clientRoutes";
import employeeRoutes from "../src/routes/employeeRoutes";
import groupRoutes from "../src/routes/groupRoutes";
import scheduleRoutes from "../src/routes/scheduleRoutes";
import businessRoutes from "../src/routes/businessRoutes";
import locationRoutes from "../src/routes/locationRoutes";
import searchRoutes from "../src/routes/searchRoutes";
import notificationRoutes from "../src/routes/notificationRoutes";
import googleCalendarRoutes from "../src/routes/googleCalendarRoutes";
import reportRoutes from "../src/routes/reportRoutes";
import slotLockRoutes from "../src/routes/slotLockRoutes";
import expenseRoutes from "../src/routes/expenseRoutes";
import { gracefulShutdown, getDatabaseInfoFromSubdomain, getPrismaClient } from "./utils/prismaClient";

dotenv.config();
dotenv.config({ path: '../.env' });

const app = express();
const server = http.createServer(app);

const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',')
  : [
      "http://localhost:5173",
      "https://dev.axd-aphrodite.com",
      "https://*.axd-aphrodite.com"
    ];

// Middleware pentru redirectionarea domeniului default
app.use((req, res, next) => {
  const origin = req.headers.origin || '';
  const host = req.headers.host || '';

  // Redirectionare pentru domeniul default onrender.com către dev (doar pentru GET requests)
  if (
    req.method === 'GET' &&
    (origin.includes('axd-aphrodite-client.onrender.com') || 
     host.includes('axd-aphrodite-client.onrender.com'))
  ) {
    return res.redirect(301, 'https://dev.axd-aphrodite.com');
  }

  next();
});

// Middleware pentru a determina businessId pe baza domeniului
// Logica:
// - localhost → businessId=1, DATABASE_URL_DEV
// - subdomeniile din baza de date → businessId din DB, DATABASE_URL corespunzător
app.use(async (req, res, next) => {
  const origin = req.headers.origin || '';
  const host = req.headers.host || '';

  // Exclud rutele speciale Google Calendar callback de la verificarea subdomeniu-ului
  // Acestea vin direct de la Google, nu de la frontend
  if (req.path === '/googleCalendar/callback') {
    // Pentru callback-ul Google Calendar, setăm businessId din state
    try {
      const { state } = req.query;
      if (state) {
        const { frontendUrl } = JSON.parse(state as string);
        // Extrage subdomeniul din frontendUrl pentru a determina businessId
        const domainMatch = frontendUrl.match(/https?:\/\/([^\.]+)\.axd-aphrodite\.com/);
        if (domainMatch) {
          const subdomain = domainMatch[1];
          const { businessId } = await getDatabaseInfoFromSubdomain(subdomain);
          (req as any).businessId = businessId;
          return next();
        }
      }
      // Fallback dacă nu putem determina businessId din state
      (req as any).businessId = 1;
      return next();
    } catch (error) {
      console.error('Eroare la determinarea businessId din callback:', error);
      (req as any).businessId = 1;
      return next();
    }
  }

  let businessId: number | undefined = undefined;
  let subdomain: string | undefined = undefined;

  // Pentru dezvoltare locală (folosește URL_DEV)
  if (origin.includes('localhost') || host.includes('localhost')) {
    businessId = 1; // Default pentru development local (folosește URL_DEV)
    (req as any).businessId = businessId;
    return next();
  }
  
  // Extrage subdomeniul din origin sau host
  const domainMatch = (origin || host).match(/https?:\/\/([^\.]+)\.axd-aphrodite\.com/);
  if (domainMatch) {
    subdomain = domainMatch[1];
  }
  
  if (!subdomain) {
    return res.status(403).json({ 
      error: 'Acces interzis',
      message: 'Acest subdomeniu nu este recunoscut'
    });
  }

  try {
    // Obține businessId din baza de date
    const { businessId: dbBusinessId } = await getDatabaseInfoFromSubdomain(subdomain);
    businessId = dbBusinessId;
    
    // Setăm businessId în request pentru a fi folosit în route-uri
    (req as any).businessId = businessId;
    
    next();
  } catch (error) {
    console.error('Eroare la determinarea businessId:', error);
    return res.status(500).json({ 
      error: 'Eroare de configurare', 
      message: 'Business-ul nu a putut fi determinat'
    });
  }
});

app.use(cors({
  origin: function(origin, callback) {
    if (!origin) return callback(null, true);

    const isAllowed = allowedOrigins.some(allowed => {
      if (allowed.includes("*")) {
        return micromatch.isMatch(origin, allowed, { nocase: true });
      }
      return origin === allowed;
    });

    if (isAllowed) {
      callback(null, true);
    } else {
      callback(new Error(`Not allowed by CORS: ${origin}`));
    }
  },
  credentials: true
}));

export const io = new Server(server, {
  cors: {
    origin: function (origin, callback) {
      if (!origin) return callback(null, true);

      const isAllowed = allowedOrigins.some(allowed => {
        if (allowed.includes("*")) {
          return micromatch.isMatch(origin, allowed, { nocase: true });
        }
        return origin === allowed;
      });

      if (isAllowed) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    methods: ["GET", "POST"],
    credentials: true
  }
});

// Export getIO pentru a putea fi folosit în controller-i
export const getIO = () => io;

app.use(express.json());

app.use("/users", userRoutes);
app.use("/dashboard", dashboardRoutes);
app.use("/services", serviceRoutes);
app.use("/appointments", appointmentRoutes);
app.use("/products", productRoutes);
app.use("/earnings", earningRoutes);
app.use("/clients", clientRoutes);
app.use("/employees", employeeRoutes);
app.use("/groups", groupRoutes);
app.use("/schedule", scheduleRoutes);
app.use("/business", businessRoutes);
app.use("/locations", locationRoutes);
app.use("/search", searchRoutes);
app.use("/notifications", notificationRoutes);
app.use("/googleCalendar", googleCalendarRoutes);
app.use("/reports", reportRoutes);
app.use("/slot-locks", slotLockRoutes);
app.use("/expenses", expenseRoutes);

io.on("connection", (socket) => {
  socket.on("dataChanged", (data) => {
    socket.broadcast.emit("refreshData", { 
      type: data.type,
      entityId: data.entityId,
      action: data.action,
      businessId: data.businessId
    });
  });
});

app.get("/", (req, res) => {
  res.send("🚀 Serverul este pornit și funcționează corect!");
});

// Endpoint pentru debugging - returnează configurația curentă
app.get("/debug/config", async (req, res) => {
  const origin = req.headers.origin || '';
  const host = req.headers.host || '';
  const businessId = (req as any).businessId;
  
  // Extrage subdomeniul
  let subdomain = 'localhost';
  let databaseType = 'DEV (localhost)';
  
  if (!origin.includes('localhost') && !host.includes('localhost')) {
    const domainMatch = (origin || host).match(/https?:\/\/([^\.]+)\.axd-aphrodite\.com/);
    if (domainMatch) {
      subdomain = domainMatch[1];
      
      try {
        const { databaseUrl } = await getDatabaseInfoFromSubdomain(subdomain);
        databaseType = databaseUrl.includes('DATABASE_URL_DEV') || databaseUrl.includes('dev') ? 
          'DEV (from database)' : 
          'PROD (from database)';
      } catch (error) {
        databaseType = 'ERROR (could not determine)';
      }
    }
  }
  
  res.json({
    origin,
    host,
    subdomain,
    businessId,
    databaseType,
    environment: process.env.NODE_ENV || 'development'
  });
});

server.listen(process.env.PORT, () => {
  // Pornește job-ul de cleanup pentru lock-urile expirate
  startCleanupJob();
});

/**
 * Job de cleanup pentru lock-urile expirate
 * Rulează la fiecare minut și curăță lock-urile din toate bazele de date
 */
function startCleanupJob() {
  setInterval(async () => {
    try {
      // Creăm un mock request pentru a putea folosi getPrismaClient
      const mockReq = { businessId: 1 } as any;
      const prisma = getPrismaClient(mockReq);
      
      // Curățăm lock-urile expirate
      await prisma.temporarySlotLock.deleteMany({
        where: {
          expiresAt: {
            lt: new Date()
          }
        }
      });
    } catch (error) {
      // Silent fail - nu afișăm erori
    }
  }, 60 * 1000); // La fiecare minut
}

// Graceful shutdown pentru Prisma
process.on('SIGINT', async () => {
  await gracefulShutdown();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await gracefulShutdown();
  process.exit(0);
});

process.on('uncaughtException', async (error) => {
  await gracefulShutdown();
  process.exit(1);
});

process.on('unhandledRejection', async (reason, promise) => {
  await gracefulShutdown();
  process.exit(1);
});
