# Agri Connect

**Direct B2B agricultural marketplace and regional logistics platform for Ethiopia.**

Agri Connect connects agricultural cooperatives and commercial farms directly with B2B buyers (hotels, restaurants, wholesalers, and retailers) and regional transporters. By uniting bulk produce discovery, order management, delivery dispatch, payment verification, and market price insights in one mobile app, the platform reduces intermediary overhead and makes regional supply chains transparent and reliable.

---

## Core Capabilities by Role

- **Farmers & Cooperatives (`farmer`)**
  - Publish and manage bulk produce listings with pricing, minimum order quantities, grade, harvest date, and photos.
  - Accept or reject buyer requests with automatic stock reservation and earnings tracking.
  - Coordinate directly with buyers and track regional price benchmarks.

- **B2B Buyers (`buyer`)**
  - Browse active farm supply across regions, search by crop or category, and filter by location.
  - Compare live category price ranges and 30-day platform demand insights.
  - Place single-item or multi-item cart orders, submit payment proof, track deliveries, chat with farmers, and leave reviews.

- **Transporters (`transporter`)**
  - View available regional pickup jobs matching their operating areas.
  - Claim deliveries, update transit status (`picked_up` → `in_transit` → `delivered`), open map routes, and contact farmers or buyers.

- **Administrators (`admin`)**
  - Verify user accounts, moderate product listings, and review manual transfer or cash-on-delivery payments.
  - Manage disputes and refunds, configure platform commission rates, and inspect the audit trail.

---

## Tech Stack

- **Mobile Client:** React Native, Expo SDK 58, Expo Router, TypeScript (`app/`, `src/`)
- **Backend API:** Node.js, Express 5, TypeScript, Zod validation, JWT authentication (`backend/src/`)
- **Database:** MongoDB with Mongoose (`backend/src/models/`)

---

## Project Structure

```text
app/                  Expo Router screens for Buyer, Farmer, Transporter, and Admin flows
src/
  components/         Shared UI components
  hooks/              Data-fetching hooks
  services/           API client, configurable server URL, and secure token storage
  state/              Session and shopping cart context
  types/              Shared TypeScript domain types
backend/
  src/models/         Mongoose schemas (User, Product, Order, Delivery, Payment, Review, Message, Notification)
  src/routes/         REST API endpoints under /api
render.yaml           Render deployment blueprint for the backend API
eas.json              EAS Build profiles (including preview Android APK)
```

---

## Getting Started

### Prerequisites
- Node.js 22+
- A MongoDB instance (local MongoDB or MongoDB Atlas)

### 1. Configure Environment Variables

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item .env.example .env
```

Update `backend/.env` with your `MONGODB_URI`, a 32+ character `JWT_SECRET`, and administrator credentials (`ADMIN_PHONE` and `ADMIN_PASSWORD`).

### 2. Install Dependencies & Seed Data

```powershell
npm install
npm run api:seed-admin
npm run api:seed-demo
```

### 3. Run Locally

Start the Express API (`http://localhost:4000`, health check at `/health`):

```powershell
npm run api:dev
```

In a second terminal, start the Expo app:

```powershell
npm run start
```

Open with **Expo Go** (same Wi-Fi), Android Emulator (`a`), or Web (`w`). Users can sign in with email or Ethiopian phone numbers starting with `09...` or `+251...`.

---

## Deployment & Mobile Builds

- **Cloud API (Render):** Push this repository to GitHub and create a Blueprint from `render.yaml` (or a Web Service pointing to `backend/` with `npm install` and `npm run start`).
- **Android APK (EAS):** Configure `EXPO_PUBLIC_API_URL` in `eas.json` and run `eas build -p android --profile preview`. You can also switch or test API server URLs anytime from the **Server** panel on the app's Sign in screen.
