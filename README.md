# SpendTrack
<<<<<<< HEAD

**Personal Finance & Expense Analytics Platform**

SpendTrack is a personal finance and expense analytics platform that allows users to manage income, track expenses, categorize transactions, set monthly budgets and analyze their spending patterns.

---

## Technology Stack

| Layer    | Technology                        |
|----------|-----------------------------------|
| Frontend | React.js, Vite, JavaScript, Tailwind CSS |
| Backend  | Node.js, Express.js, JavaScript ES Modules |
| Database | MySQL 8.0+ *(Phase 1.2 — not yet configured)* |

---

## Project Status

**Module 1 — Project Initialization** ✅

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
│   ├── app.js
│   ├── server.js
│   └── package.json
│
├── database/               # SQL scripts (Phase 1.2+)
│
├── .gitignore
└── README.md
```

---

## Prerequisites

- [Node.js](https://nodejs.org/) v18 or higher
- npm v9 or higher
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
# Copy the example file and edit if needed
cp .env.example .env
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

| Service        | URL                             |
|----------------|---------------------------------|
| Frontend       | http://localhost:5173           |
| Backend API    | http://localhost:5000           |
| Health Check   | http://localhost:5000/api/health |

---

## API Endpoints

| Method | Endpoint      | Description          |
|--------|---------------|----------------------|
| GET    | /api/health   | Server health check  |

---

## Notes

- MySQL database setup is planned for **Phase 1.2** and has not been configured yet.
- Frontend and backend are independent applications — run them in separate terminals.

=======
A full-stack personal finance app for tracking income, expenses, and budgets, featuring SQL-powered financial analytics and an interactive dashboard. Built with React, Node.js, Express, and MySQL. (Ongoing)
>>>>>>> d97b7fee0a5f6b2110d2608575844e7787903802
