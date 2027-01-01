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
- **Phase 1.4** — Database Integrity & Schema Audit *(in progress)*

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
