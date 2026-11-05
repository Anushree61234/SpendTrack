/**
 * SpendTrack — Database Setup Script (Phase 1.2)
 *
 * Creates the spendtrack_db database if it doesn't exist.
 * Run from the backend/ directory: node scripts/setupDb.js
 *
 * Does NOT create application tables — that's Phase 1.3.
 * Does NOT drop or modify any existing database.
 */

import mysql from 'mysql2/promise'
import dotenv from 'dotenv'

dotenv.config()

const {
  DB_HOST     = 'localhost',
  DB_PORT     = '3306',
  DB_USER     = 'root',
  DB_PASSWORD = '',
  DB_NAME     = 'spendtrack_db',
} = process.env

async function setupDatabase() {
  // Connect WITHOUT a database selected — so we can CREATE the database itself
  const connection = await mysql.createConnection({
    host:     DB_HOST,
    port:     Number(DB_PORT),
    user:     DB_USER,
    password: DB_PASSWORD,
  })

  try {
    console.log(`\n  Connecting to MySQL as ${DB_USER}@${DB_HOST}:${DB_PORT}...`)

    await connection.execute(`
      CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\`
        CHARACTER SET utf8mb4
        COLLATE utf8mb4_0900_ai_ci
    `)
    console.log(`  ✓ Database '${DB_NAME}' created (or already exists)`)

    // Confirm it exists in information_schema
    const [rows] = await connection.execute(
      `SELECT SCHEMA_NAME, DEFAULT_CHARACTER_SET_NAME, DEFAULT_COLLATION_NAME
       FROM information_schema.SCHEMATA
       WHERE SCHEMA_NAME = ?`,
      [DB_NAME]
    )

    if (rows.length > 0) {
      const db = rows[0]
      console.log(`\n  Database confirmed:`)
      console.log(`    Name:      ${db.SCHEMA_NAME}`)
      console.log(`    Charset:   ${db.DEFAULT_CHARACTER_SET_NAME}`)
      console.log(`    Collation: ${db.DEFAULT_COLLATION_NAME}`)
    }

    console.log(`\n  ✅ Database setup complete. Ready for Phase 1.3.\n`)
  } catch (err) {
    console.error(`\n  ✗ Setup failed: ${err.message}\n`)
    process.exit(1)
  } finally {
    await connection.end()
  }
}

setupDatabase()

