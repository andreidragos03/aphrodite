# Aphrodite

Aphrodite is a full-stack CRM for beauty salons and barber shops: appointments, an embeddable online booking page, per-employee schedules, Google Calendar sync, SMS/email notifications, multi-location support, and accounting/reporting — all behind a permission-gated dashboard.

The project was built as production software for real salon clients, running multi-tenant across several businesses on a single deployment.

## Features

- **Appointments** — calendar-style scheduling, conflict detection against both existing bookings and other users' in-progress bookings, cancel/complete/reschedule flows
- **Online booking** — a public, unauthenticated booking page clients use to pick a location, service, employee, date and time slot themselves
- **Temporary slot locking** — a 5-minute reservation on a time slot while a client is mid-booking, so two people can't double-book the same slot; released on submit, on abandonment (expiry), or extendable while the user is still active
- **Google Calendar sync** — two-way OAuth2 integration per employee; appointments are pushed to the employee's personal Google Calendar as locked (non-draggable) events tagged as Aphrodite-owned, and cleaned up automatically when sync is disabled or an appointment changes
- **Notifications** — SMS (via SMSLink.ro) and email (via SMTP/Nodemailer) for confirmation, update, reminder, completion and cancellation events, each independently toggleable per business; a scheduled job also sends upcoming-appointment reminders and low-stock alerts
- **Multi-location, multi-tenant** — one business can run several physical locations; a single deployment serves multiple independent businesses, each resolved from its subdomain and routed to its own dev/prod database
- **Employees & schedules** — weekly work schedules (including alternating-week patterns), yearly reduced/closed days, employee types (Administrator, Manager, Receptionist, Specialist)
- **Clients** — client records with an auto-computed loyalty tier (Bronze/Silver/Gold/Premium) based on rolling monthly average spend, configurable per business
- **Services & products** — service catalog with duration/price, per-service product consumption (a haircut can "use" a bottle of dye), automatic stock decrement and low-stock notifications on appointment completion
- **Money** — earnings recorded per completed appointment (cash/card split, discounts), expenses, an accounting/reports section with period filters (today, last 7 days, this month, this year, custom range), and an optional fiscal cash-register/receipt integration (see below)
- **Auth & permissions** — JWT-based login, bcrypt password hashing, email-based password reset (short-lived signed tokens), and a group/permission system where every screen and action (view vs. manage) is gated per user group
- **Real-time updates** — a Socket.IO channel broadcasts data-changed events so every open dashboard (and the slot-lock state on the public booking page) stays in sync without polling

## Architecture

| Directory | What it is | Stack |
|---|---|---|
| `client/` | The CRM web app | React 18, TypeScript, Vite, MUI, Tailwind CSS, FullCalendar |
| `server/` | REST API + Socket.IO | Node.js, Express, TypeScript, Prisma, PostgreSQL |
| `website/` | Public marketing site (static) | HTML/CSS |

**Multi-tenancy** is resolved per-request from the origin/host header: `*.axd-aphrodite.com` subdomains map to a business, `dev.axd-aphrodite.com`/`localhost` map to a fixed dev business. Middleware in `server/src/index.ts` looks the subdomain up in the database, attaches `businessId` to the request, and `getPrismaClient()` hands back a cached Prisma client pointed at either the dev or prod connection string — so every business's data lives in one of two databases, partitioned logically by `businessId`/`locationId`, not by separate database instances.

```text
  request (Host: magic.axd-aphrodite.com)
            |
            v
    subdomain middleware  ---->  Business.subdomain lookup
            |                              |
            v                              v
   req.businessId = 42          DATABASE_URL_DEV / _PROD
            |                              |
            +---------------+--------------+
                            v
                    getPrismaClient(req)
                            |
              +-------------+-------------+
              |             |             |
         Appointments   Employees     Earnings / Reports
              |
      +-------+--------+
      |                |
  Google Calendar   SMS / Email
     sync (OAuth2)   (SMSLink / SMTP)
```

**Cash register integration** follows the same pattern AsyncFlow uses for storage: `server/src/utils/cashRegister/` defines a `CashRegisterDriver` interface and a `driverFactory.ts` that picks a concrete driver (Datecs, Ciel, Tremol, SmartBill, Partner, Daisy, Incotex, or a Custom HTTP driver) based on the location's configured provider — so adding fiscal-receipt hardware support for a new POS vendor means writing one driver, not touching the earnings flow.

## Installation

### 1. Server

```bash
cd server
npm install
cp .env.example .env   # fill in the values (see comments inside)
npx prisma generate --schema database/schema_dev.prisma
npx prisma db push --schema database/schema_dev.prisma
npm run dev
```

Environment variables (`server/.env.example`):

| Variable | Purpose |
|---|---|
| `ALLOWED_ORIGINS` | comma-separated CORS allowlist |
| `DATABASE_URL_DEV` / `DATABASE_URL_PROD` | PostgreSQL connection strings (Prisma) |
| `EMAIL_HOST` / `EMAIL_PORT` / `EMAIL_USER` / `EMAIL_PASS` | SMTP for confirmations, reminders, password reset |
| `SMSLINK_CONNECTION_ID` / `SMSLINK_PASSWORD` | SMSLink.ro credentials |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth (Calendar sync) |
| `GOOGLE_SERVICE_ACCOUNT_KEY` | Google service account JSON |
| `JWT_SECRET` | JWT signing secret |
| `PORT` | server port |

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

`database/schema_dev.prisma` / `schema_prod.prisma` are separate Prisma schemas for the dev and prod databases; `database/add_business.ts` is an interactive script for onboarding a new salon into the production database.

## Quick Start

Log in and fetch the current user's permissions (used by the client to decide which screens to render):

```bash
curl -X POST http://localhost:8080/users/login \
  -H "Content-Type: application/json" \
  -d '{"email": "owner@salon.example", "password": "..."}'
# -> { token, employee, user }

curl http://localhost:8080/users/permissions/<userId> \
  -H "Authorization: Bearer <token>"
# -> { permissions: [{ id, name, type }] }
```

Creating an appointment (server checks that the client/employee/services belong to the business, then checks for scheduling conflicts before creating):

```bash
curl -X POST http://localhost:8080/appointments \
  -H "Authorization: Bearer <token>" -H "Content-Type: application/json" \
  -d '{
    "date": "2026-08-20T10:00:00.000Z",
    "clientId": 12,
    "employeeId": 3,
    "locationId": 1,
    "appointmentServices": [{ "serviceId": 5 }]
  }'
```

The public booking flow at `client/.../OnlineBooking.tsx` (served at `/online-booking`, no auth) drives the same appointment endpoints plus `/slot-locks` to reserve a slot while the visitor fills in their details.

## Online Booking

`OnlineBooking.tsx` is a public, unauthenticated multi-step wizard (location → services → employee → date → time → contact details) that composes the same `/appointments` and `/slot-locks` endpoints the dashboard uses. Before submitting, it calls `POST /slot-locks/reserve` with a client-generated session id, which creates a `TemporarySlotLock` row that expires after 5 minutes; the lock is extended while the visitor is still active and released on submit or abandonment. Both `addAppointment` and `updateAppointment` on the server independently re-check for lock conflicts (`slot_locked`), employee conflicts (`employee_conflict`) and client double-booking (`client_conflict`) before writing, so the lock is a UX nicety, not the only safety net. A background cleanup job in `server/src/index.ts` sweeps expired locks every minute.

## Calendar Sync

Each employee can connect their own Google account via OAuth2 (`GET /googleCalendar/auth` → Google consent screen → `GET /googleCalendar/callback`). On connect, Aphrodite writes the employee's current and future appointments into their **primary** Google Calendar as `locked: true` events (so they can't be dragged around, similar to how Calendly does it), tagged with `extendedProperties.private.source = "Aphrodite"` so only Aphrodite-created events are ever touched. Specialists only get their own appointments synced; Administrators/Managers/Receptionists get the whole business's schedule. Sync re-runs automatically after any appointment is created, updated, cancelled or deleted, and disabling sync (`POST /googleCalendar/disable`) walks the calendar and deletes only the tagged events, leaving the employee's personal events untouched.

## Notifications

Every appointment lifecycle event (confirmed, updated, completed, cancelled) plus a scheduled reminder can trigger an SMS (SMSLink.ro), an email (SMTP via Nodemailer), or both — each channel/event pair is a separate boolean on the `Business` model (e.g. `smsConfirmationEnabled`, `emailReminderEnabled`), so a salon can turn off SMS reminders without losing email confirmations. Sends happen after the HTTP response is returned (fire-and-forget with a short `setTimeout`) so notification delivery never blocks the API response. SMS usage is logged per message (`SmsUsage`: type, recipient, length, cost, success/failure) for auditing and cost tracking. Low-stock notifications are generated separately, whenever a product's stock crosses its business-configured threshold during appointment completion.

## Multi-location & Permissions

A `Business` owns one or more `Location`s; most entities (employees, services, products, appointments, earnings, expenses, schedules) hang off a `Location`, while clients and user groups hang off the `Business` directly, so client records and loyalty tiers are shared across a business's locations. Every write endpoint re-validates that the referenced client/employee/service actually belongs to the requesting business (and, where relevant, the requesting location) before touching the database — the same check appears independently in `add`/`update`/`finish`/`cancel` across `appointmentController.ts`, `userController.ts` and `googleCalendarController.ts`.

Permissions are group-based: each `Group` (e.g. "Receptionists", "Specialists") has a set of `Permission`s, each permission has a type (`Vizualizare`/view or `Manipulare`/manage). The client mirrors this with a `PermissionProtectedRoute` wrapper around every route in `App.tsx`, so a user without "Manage Appointments" never even reaches the add/edit forms, independent of the server-side checks.

## Project Structure

```text
Aphrodite/
|
+-- client/
|   +-- src/
|       +-- api/            # axios instance, auth header + locationId injection
|       +-- auth/            # Login, ResetPassword
|       +-- context/         # Permission, Subscription, Socket, Location, Theme
|       +-- layout/          # app shell
|       +-- pages/
|       |   +-- appointments/    # Appointments, AddAppointment, EditAppointment, OnlineBooking
|       |   +-- clients/
|       |   +-- dashboard/
|       |   +-- earnings/
|       |   +-- employees/
|       |   +-- expenses/
|       |   +-- accounting/
|       |   +-- products/
|       |   +-- reports/
|       |   +-- services/
|       |   +-- settings/        # groups & permissions
|       |   +-- profile/
|       +-- themes/
|
+-- server/
|   +-- src/
|       +-- routes/          # one router per resource
|       +-- controllers/     # one controller per resource
|       +-- utils/
|       |   +-- prismaClient.ts      # multi-tenant client resolution
|       |   +-- smsEmailService.ts   # SMS/email sending + per-business settings
|       |   +-- cashRegister/        # driver-per-vendor fiscal receipt integration
|       +-- index.ts         # Express app, CORS, subdomain middleware, Socket.IO
|   +-- database/
|       +-- schema_dev.prisma
|       +-- schema_prod.prisma
|       +-- inserts_dev.ts   # dev seed data
|       +-- add_business.ts  # onboard a new salon into prod
|
+-- website/                 # static marketing site
```

## Future Improvements

- Automated tests (unit tests for controllers/notification logic, integration tests for the appointment-conflict and slot-lock paths) — the project currently has none
- CI (lint + build on push/PR)
- Centralizing the repeated "does this client/employee/service belong to this business" checks into shared middleware instead of re-implementing them per controller
- Replacing the polling-free but silent error handling in background jobs (calendar sync, notification sends) with real logging/alerting
- A typed API client on the frontend instead of loosely-typed axios responses

## License

Proprietary — internal/client project, not currently under an open-source license.
