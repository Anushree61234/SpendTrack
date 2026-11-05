import mysql from 'mysql2/promise'
import dotenv from 'dotenv'

dotenv.config()

// ── Connection Pool ───────────────────────────────────────────────────────────
//
// A connection pool keeps a set of reusable database connections open.
// Instead of opening and closing a fresh connection on every request
// (which is slow and resource-heavy), we borrow a connection from the pool,
// use it, then return it automatically.
//
// connectionLimit: maximum number of simultaneous connections allowed.
// waitForConnections: if all connections are busy, queue the request instead
//   of throwing an error immediately.
// queueLimit: 0 means unlimited queuing (requests wait until a connection is free).

const pool = mysql.createPool({
  host:               process.env.DB_HOST     || 'localhost',
  port:               Number(process.env.DB_PORT) || 3306,
  user:               process.env.DB_USER     || 'root',
  password:           process.env.DB_PASSWORD || '',
  database:           process.env.DB_NAME     || 'spendtrack_db',
  connectionLimit:    10,
  waitForConnections: true,
  queueLimit:         0,
  // Ensure correct character encoding for all queries
  charset:            'utf8mb4',
})

export default pool

