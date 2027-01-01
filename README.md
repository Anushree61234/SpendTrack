# SpendTrack

**Personal Finance & Expense Analytics Platform**

SpendTrack is a full-stack personal finance and expense analytics platform for tracking income, managing expenses, categorizing transactions, setting monthly budgets, and analyzing spending patterns.

---

## Technology Stack

| Layer    | Technology                                |
|----------|-------------------------------------------|
| Frontend | React.js, Vite, JavaScript, Tailwind CSS  |
| Backend  | Node.js, Express.js, JavaScript ES Modules |
| Database | MySQL 8.0 (`mysql2`)                      |

---

## Project Status

- **Phase 1.1** — Project Initialization ✅
- **Phase 1.2** — MySQL Database Setup & Backend Connectivity ✅
- **Phase 1.3** — Database Schema Design & Table Creation ✅
- **Phase 1.4** — Database Integrity & Schema Audit ✅
- **Phase 1.5** — Seed Data ✅
- **Phase 1.6** — SQL Validation & Documentation ✅
- **Phase 2.1** — Backend Authentication Setup ✅

---

## Folder Structure

```
SpendTrack/
│
├── frontend/               # React + Vite application
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── App.jsx
│   │   ├── App.css
│   │   ├── index.css
│   │   └── main.jsx
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
│
├── backend/                # Express.js API server
│   ├── config/
│   ├── controllers/
│   ├── routes/
│   ├── middleware/
│   ├── models/
│   ├── services/
│   ├── scripts/
│   ├── app.js
│   ├── server.js
│   └── package.json
│
├── database/               # SQL schema, integrity rules & docs
│   ├── init.sql
│   ├── schema.sql
│   ├── integrity.sql
│   └── README.md
│
├── .gitignore
└── README.md
```

---

## Prerequisites

- [Node.js](https://nodejs.org/) v18 or higher
- npm v9 or higher
- MySQL 8.0+
- Git

---

## Frontend

### Install

```bash
cd frontend
npm install
```

### Start development server

```bash
npm run dev
```

Runs at: **http://localhost:5173**

### Build for production

```bash
npm run build
```

---

## Backend

### Install

```bash
cd backend
npm install
```

### Configure environment

```bash
cp .env.example .env
# Edit backend/.env with your local MySQL credentials
```

### Database setup & verification

```bash
npm run db:setup      # Create spendtrack_db
npm run db:schema     # Create tables
npm run db:integrity  # Apply CHECK constraints and triggers
npm run db:audit      # Inspect live database state
npm run db:test       # Run database constraint & integrity tests
```

### Start development server (with hot reload)

```bash
npm run dev
```

### Start production server

```bash
npm start
```

Runs at: **http://localhost:5000**

---

## Local Development URLs

| Service        | URL                              |
|----------------|----------------------------------|
| Frontend       | http://localhost:5173            |
| Backend API    | http://localhost:5000            |
| Health Check   | http://localhost:5000/api/health |
| DB Health      | http://localhost:5000/api/health/db |

---

## API Endpoints

| Method | Endpoint        | Description               |
|--------|-----------------|---------------------------|
| GET    | /api/health     | Server health check       |
| GET    | /api/health/db  | MySQL database health check |
| POST   | /api/auth/register | Register new user *(Phase 2.2)* |
| POST   | /api/auth/login    | Authenticate user *(Phase 2.3)* |
| POST   | /api/auth/logout   | Destroy session *(Phase 2.3)* |
| GET    | /api/auth/me       | Get current authenticated user *(Phase 2.3)* |

---

## Authentication Architecture (Phase 2.1)

- **Dependencies**:
  - `bcryptjs` — Password hashing (to be used in registration/login).
  - `express-session` — HTTP session middleware.
  - `express-mysql-session` — Persistent MySQL-backed session store using the existing `mysql2/promise` pool (replaces in-memory `MemoryStore`).
- **Folder Structure**:
  - `backend/config/session.js` — Session middleware & MySQL session store configuration.
  - `backend/middleware/authMiddleware.js` — `requireAuth` session guard.
  - `backend/services/authService.js` — Authentication helpers (`sanitizeUser` strips `password_hash`).
  - `backend/controllers/authController.js` — Authentication route handlers (scaffolded in Phase 2.1).
  - `backend/routes/authRoutes.js` — `/api/auth/*` route definitions.
- **Session Configuration**:
  - Cookie name: `spendtrack.sid`
  - `httpOnly: true`, `resave: false`, `saveUninitialized: false`
  - `sameSite: 'lax'` (default for same-site/localhost; only switch to `'none'` with `secure: true` if deployed across separate origins)
  - `secure: true` in production (`NODE_ENV=production`), `false` on local HTTP
  - Default expiration: `24 hours` (`SESSION_MAX_AGE_MS=86400000`)
- **Required Environment Variables** (`backend/.env`):
  - `SESSION_SECRET` — Strong random secret (never hardcoded or committed)
  - `NODE_ENV` — `development` or `production`
  - `SESSION_MAX_AGE_MS` — Optional session lifetime in milliseconds
