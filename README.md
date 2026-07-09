# Aphrodite — Salon & Barbershop Management CRM

<p align="justify">A full-stack CRM for beauty salons and barber shops: appointments with online booking, clients, employees and schedules, services, products, expenses and earnings, accounting reports — with Google Calendar sync and SMS/email notifications.</p>

## Features

- **Appointments** — calendar view, per-employee schedules (including alternating-week schedules), online booking page for clients
- **Google Calendar sync** — two-way: appointments appear in the employee's personal calendar and are cleaned up when sync is disabled
- **Notifications** — SMS (SMSLink.ro) and email confirmations/reminders
- **Clients, services, products** — full management, per-location
- **Multi-location** — one business, multiple salons
- **Money** — earnings, expenses, accounting and reports pages
- **Auth & permissions** — JWT auth, password reset by email, per-group permissions
- **Real-time updates** — Socket.IO keeps open dashboards in sync

## Architecture

| Directory | What it is | Stack |
|---|---|---|
| `client/` | The CRM web app | React, TypeScript, Vite, Tailwind CSS |
| `server/` | REST API + Socket.IO | Node.js, Express, TypeScript, Prisma, PostgreSQL |
| `website/` | Public marketing site (static) | HTML/CSS |

## Setup

### 1. Server

```bash
cd server
npm install
cp .env.example .env   # fill in the values (see comments inside)
npx prisma generate --schema database/schema_dev.prisma
npx prisma db push --schema database/schema_dev.prisma
npm run dev
```

Optional: seed the dev database with demo data (businesses, employees, services, appointments):

```bash
npx ts-node database/inserts_dev.ts
```

### 2. Client

```bash
cd client
npm install
cp .env.example .env   # set VITE_APP_URL
npm run dev
```

Open `http://localhost:5173`.

## Notes

- `database/schema_dev.prisma` / `schema_prod.prisma` — separate schemas for the dev and prod databases; the server picks the connection string from `DATABASE_URL_DEV` / `DATABASE_URL_PROD`.
- `database/add_business.ts` — interactive script for onboarding a new salon into the production database.
