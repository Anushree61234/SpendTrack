import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'

import healthRouter from './routes/health.js'

dotenv.config()

const app = express()

// ── Middleware ────────────────────────────────────────────────────────────────

app.use(express.json())

app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
}))

// ── Routes ────────────────────────────────────────────────────────────────────

app.use('/api/health', healthRouter)

// ── 404 Handler ──────────────────────────────────────────────────────────────

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  })
})

// ── Centralized Error Handler ─────────────────────────────────────────────────

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('[Error]', err.stack || err.message)

  const status = err.status || err.statusCode || 500
  res.status(status).json({
    success: false,
    message: err.message || 'Internal server error',
  })
})

export default app

