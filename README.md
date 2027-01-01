# Agri Connect

Agri Connect is a MERN + React Native mobile B2B marketplace for Ethiopian agricultural cooperatives, commercial farms, B2B buyers (hotels, restaurants, wholesalers), and regional transporters. The mobile app (Expo + React Native) talks to an Express + Node.js REST API backed by MongoDB.

## Stack

- **Mobile Client:** React Native + Expo Router (`app/`, `src/`)
- **Backend API:** Node.js + Express (`backend/src/`)
- **Database:** MongoDB via Mongoose (works with local **MongoDB Community Server** or **MongoDB Atlas** — no Docker required)

## Open and run from VS Code

Open this `agri-connect` folder in VS Code.

### 1. Start MongoDB (Local or Atlas)

- **Option A — Local MongoDB Community Server:** Install [MongoDB Community Server](https://www.mongodb.com/try/download/community) on Windows (it runs as a Windows service on `mongodb://127.0.0.1:27017` automatically).
- **Option B — MongoDB Atlas (free cloud database):** Create a free cluster on [MongoDB Atlas](https://www.mongodb.com/atlas) and put its `mongodb+srv://...` connection string in `backend/.env` as `MONGODB_URI`.

### 2. Configure and start the Express API

In a VS Code terminal at the project root:

```powershell
Copy-Item backend/.env.example backend/.env
```

Edit `backend/.env`. Replace `JWT_SECRET` with a private random value of at least 32 characters, set `ADMIN_PHONE` and `ADMIN_PASSWORD` (at least 12 characters), and verify `MONGODB_URI`.

Install dependencies once, seed the administrator and sample products/users, and start the API:

```powershell
npm install
npm run api:seed-admin
npm run api:seed-demo
npm run api:dev
```

The API listens on `http://localhost:4000`; its health endpoint is `http://localhost:4000/health`. Keep this terminal running.

### 3. Start the React Native mobile app (Expo)

In a second VS Code terminal at the project root:

```powershell
Copy-Item .env.example .env
npm run start
```

- **Physical phone (Android / iOS):** Install **Expo Go** on your phone, connect to the same Wi-Fi as your PC, and scan the QR code shown in the terminal.
- **Android Emulator:** Press `a` in the Expo terminal (or run `npm run android`).
- **iOS Simulator (macOS):** Press `i` in the Expo terminal (or run `npm run ios`).

You can also run these from **Terminal → Run Task...** using the tasks in `.vscode/tasks.json`.

## Included product flows

- Phone/email and password registration, login, session persistence in `expo-secure-store`, role-based screens, editable profile, and administrator account verification.
- Farmer listing create, update, moderation, archive, and inventory; buyer search, location filters, product details, cart, and batch checkout requests.
- Server-calculated commissions and stock reservation when a farmer accepts an order.
- Order status transitions, transporter claim and delivery tracking, in-app messages, notifications, and reviews.
- Cash-on-delivery/manual-transfer payment records with administrator review. A receipt or reference never counts as proof of settlement by itself.
- Administrator user/listing/payment/dispute review, refund recording, audit trail, and platform overview.
- Administrator-configurable commission rate for new orders; each order snapshots its rate and amount when placed.
- Market price comparison and a 30-day platform-demand baseline from current listings and fulfilled platform orders.

## Backend routes

The API is mounted under `/api`. Main groups are `/auth`, `/products`, `/orders`, `/payments`, `/deliveries`, `/messages`, `/reviews`, `/notifications`, `/uploads`, `/market/insights`, and protected `/admin` routes. Role checks and ownership checks are enforced on the server.

## Project layout

```text
app/                  Expo Router mobile screens for all four roles
src/components/       Shared React Native interface components
src/services/         API client and secure token storage
src/state/            Session and cart state
src/theme/            Design tokens
src/types/            Client domain types
backend/src/models/   Mongoose schemas
backend/src/routes/   REST endpoints and business rules
```
