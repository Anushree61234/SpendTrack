import session from 'express-session'
import MySQLStoreFactory from 'express-mysql-session'
import dotenv from 'dotenv'
import pool from './db.js'

dotenv.config()

const MySQLStore = MySQLStoreFactory(session)

const sessionSecret = process.env.SESSION_SECRET
if (!sessionSecret) {
  throw new Error('SESSION_SECRET environment variable is required')
}

const isProduction = process.env.NODE_ENV === 'production'
const sessionMaxAge = Number(process.env.SESSION_MAX_AGE_MS) || 1000 * 60 * 60 * 24 // 24 hours

// Persistent MySQL-backed session store (replaces in-memory MemoryStore)
export const sessionStore = new MySQLStore(
  {
    createDatabaseTable: true,
    clearExpired: true,
    checkExpirationInterval: 15 * 60 * 1000, // 15 minutes
    expiration: sessionMaxAge,
  },
  pool
)

const sessionMiddleware = session({
  name: 'spendtrack.sid',
  secret: sessionSecret,
  store: sessionStore,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: isProduction,
    // Use 'lax' as the secure default (same-site localhost in dev, and same-site
    // deployment in production). Switch to 'none' (with secure: true) only if
    // frontend and backend are deployed on separate cross-site origins.
    sameSite: 'lax',
    maxAge: sessionMaxAge,
  },
})

export default sessionMiddleware

