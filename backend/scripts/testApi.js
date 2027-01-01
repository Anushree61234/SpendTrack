/**
 * SpendTrack — Full API Test Suite
 * Tests: health endpoint, DB health endpoint, 404 handler
 * Run from backend/: node scripts/testApi.js
 */

import http from 'http'
import app from '../app.js'
import { sessionStore } from '../config/session.js'
import pool from '../config/db.js'

const PORT = 5099 // Isolated test port

function request(path) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: PORT,
        path,
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      },
      (res) => {
        let body = ''
        res.on('data', chunk => { body += chunk })
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(body) })
          } catch {
            resolve({ status: res.statusCode, body })
          }
        })
      }
    )
    req.on('error', reject)
    req.end()
  })
}

let passed = 0
let failed = 0

function check(label, condition, detail = '') {
  if (condition) {
    console.log(`  PASS ✓  ${label}`)
    passed++
  } else {
    console.log(`  FAIL ✗  ${label}${detail ? ' — ' + detail : ''}`)
    failed++
  }
}

async function runTests() {
  await sessionStore.onReady()

  const server = http.createServer(app)
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(PORT, '127.0.0.1', resolve)
  })

  try {
    console.log('\n=== SpendTrack Phase 1.2 — API Tests ===\n')

    // ── Test C: GET /api/health ──────────────────────────────────────────────
    console.log('Test C: GET /api/health')
    const h = await request('/api/health')
    check('Status 200', h.status === 200, `got ${h.status}`)
    check('success: true', h.body.success === true)
    check('message correct', h.body.message === 'SpendTrack backend is running')
    console.log(`  Response: ${JSON.stringify(h.body)}\n`)

    // ── Test D: GET /api/health/db ───────────────────────────────────────────
    console.log('Test D: GET /api/health/db')
    const db = await request('/api/health/db')
    check('Status 200', db.status === 200, `got ${db.status}`)
    check('success: true', db.body.success === true)
    check('message correct', db.body.message === 'MySQL database connected successfully')
    check('database: spendtrack_db', db.body.database === 'spendtrack_db')
    check('serverVersion present', typeof db.body.serverVersion === 'string' && db.body.serverVersion.length > 0)
    console.log(`  Response: ${JSON.stringify(db.body)}\n`)

    // ── Test: GET /api/nonexistent → 404 ────────────────────────────────────
    console.log('Test: 404 handler')
    const nf = await request('/api/nonexistent')
    check('Status 404', nf.status === 404, `got ${nf.status}`)
    check('success: false', nf.body.success === false)
    console.log(`  Response: ${JSON.stringify(nf.body)}\n`)

    console.log(`=== Results: ${passed} passed, ${failed} failed ===\n`)
    if (failed > 0) {
      process.exitCode = 1
    }
  } finally {
    // Always close server, session store (clears expiration timer), and MySQL pool
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()))
    })
    await sessionStore.close()
    await pool.end()
  }
}

runTests().catch((err) => {
  console.error('API test runner error:', err.message)
  process.exitCode = 1
})
