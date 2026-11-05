import { Router } from 'express'
import { checkDatabaseHealth } from '../services/dbHealthService.js'

const router = Router()

// ── GET /api/health ───────────────────────────────────────────────────────────
// Confirms the Express server is running.
// No database interaction — always fast.

router.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'SpendTrack backend is running',
  })
})

// ── GET /api/health/db ────────────────────────────────────────────────────────
// Confirms that the MySQL database is reachable and responding.
// Returns the active database name and server version retrieved live from MySQL.

router.get('/db', async (req, res) => {
  try {
    const { database, serverVersion } = await checkDatabaseHealth()

    res.status(200).json({
      success:       true,
      message:       'MySQL database connected successfully',
      database,
      serverVersion,
    })
  } catch (err) {
    // Log the full error on the server for diagnostics — but never send
    // credentials, stack traces or connection details to the client.
    console.error('[DB Health] Connection failed:', err.message)

    res.status(503).json({
      success: false,
      message: 'Database connection failed. Check server logs for details.',
    })
  }
})

export default router
