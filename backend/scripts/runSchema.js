/**
 * SpendTrack — Schema Runner (Phase 1.3)
 * Reads database/schema.sql and executes it against spendtrack_db.
 * Run from backend/: node scripts/runSchema.js
 */

import mysql from 'mysql2/promise'
import dotenv from 'dotenv'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

dotenv.config()

const __dirname = dirname(fileURLToPath(import.meta.url))
const schemaPath = resolve(__dirname, '../../database/schema.sql')

const {
  DB_HOST     = 'localhost',
  DB_PORT     = '3306',
  DB_USER     = 'root',
  DB_PASSWORD = '',
  DB_NAME     = 'spendtrack_db',
} = process.env

async function runSchema() {
  const connection = await mysql.createConnection({
    host:               DB_HOST,
    port:               Number(DB_PORT),
    user:               DB_USER,
    password:           DB_PASSWORD,
    database:           DB_NAME,
    multipleStatements: true,   // Required to run the full SQL file at once
  })

  try {
    console.log(`\n  Connecting to ${DB_NAME} at ${DB_HOST}:${DB_PORT}...`)

    const sql = readFileSync(schemaPath, 'utf8')
    console.log(`  Executing schema.sql...`)

    await connection.query(sql)
    console.log(`  ✓ Schema executed successfully\n`)

    // Verify: list all tables
    const [tables] = await connection.query('SHOW TABLES')
    const tableNames = tables.map(t => Object.values(t)[0])
    console.log(`  Tables in ${DB_NAME}:`)
    tableNames.forEach(t => console.log(`    ✓ ${t}`))

    // Describe each table for verification
    for (const table of tableNames) {
      console.log(`\n  DESCRIBE ${table}:`)
      const [cols] = await connection.query(`DESCRIBE \`${table}\``)
      cols.forEach(col => {
        console.log(`    ${col.Field.padEnd(18)} ${String(col.Type).padEnd(30)} ${col.Null === 'NO' ? 'NOT NULL' : 'NULL    '} ${col.Key ? col.Key : ''}`)
      })
    }

    console.log('\n  ✅ Schema verification complete.\n')
  } catch (err) {
    console.error(`\n  ✗ Schema execution failed:\n  ${err.message}\n`)
    process.exit(1)
  } finally {
    await connection.end()
  }
}

runSchema()

