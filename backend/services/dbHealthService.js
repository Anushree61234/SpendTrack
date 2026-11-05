import pool from '../config/db.js'

/**
 * Verifies that the database connection is healthy.
 *
 * Acquires one connection from the pool, runs a lightweight query,
 * retrieves the current database name and MySQL server version,
 * then releases the connection back to the pool.
 *
 * @returns {Promise<{ database: string, serverVersion: string }>}
 * @throws  {Error} if the connection or query fails
 */
export async function checkDatabaseHealth() {
  // pool.getConnection() borrows one connection; we MUST release it in finally.
  const connection = await pool.getConnection()

  try {
    // Simple ping query — if this succeeds, MySQL is reachable and responsive.
    await connection.execute('SELECT 1 AS result')

    // Retrieve the active database name and server version in one round-trip.
    const [[row]] = await connection.execute(
      'SELECT DATABASE() AS db, VERSION() AS ver'
    )

    return {
      database:      row.db,
      serverVersion: row.ver,
    }
  } finally {
    // Always release the connection — even if the query throws.
    // This prevents connection leaks that would exhaust the pool.
    connection.release()
  }
}

