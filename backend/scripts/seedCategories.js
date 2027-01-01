/**
 * SpendTrack — Predefined Categories Seed Script (Phase 1.5)
 *
 * Seeds the 18 global predefined categories (6 INCOME, 12 EXPENSE).
 * Idempotent: checks for each category before inserting so repeated runs
 * never create duplicates and never delete, truncate, or overwrite records.
 *
 * Run from backend/: npm run db:seed
 */

import pool from '../config/db.js'

const PREDEFINED_CATEGORIES = [
  // Income categories (6)
  { name: 'Salary',        type: 'INCOME' },
  { name: 'Freelance',     type: 'INCOME' },
  { name: 'Investments',   type: 'INCOME' },
  { name: 'Business',      type: 'INCOME' },
  { name: 'Gifts',         type: 'INCOME' },
  { name: 'Other Income',  type: 'INCOME' },

  // Expense categories (12)
  { name: 'Food',           type: 'EXPENSE' },
  { name: 'Groceries',      type: 'EXPENSE' },
  { name: 'Transportation', type: 'EXPENSE' },
  { name: 'Housing',        type: 'EXPENSE' },
  { name: 'Utilities',      type: 'EXPENSE' },
  { name: 'Healthcare',     type: 'EXPENSE' },
  { name: 'Education',      type: 'EXPENSE' },
  { name: 'Entertainment',  type: 'EXPENSE' },
  { name: 'Shopping',       type: 'EXPENSE' },
  { name: 'Travel',         type: 'EXPENSE' },
  { name: 'Personal Care',  type: 'EXPENSE' },
  { name: 'Other Expense',  type: 'EXPENSE' },
]

async function seedCategories() {
  const connection = await pool.getConnection()
  let inserted = 0
  let skipped = 0

  try {
    console.log('\n=== SpendTrack — Seeding Predefined Categories ===\n')

    for (const category of PREDEFINED_CATEGORIES) {
      const [existing] = await connection.execute(
        `SELECT category_id
           FROM categories
          WHERE category_name = ?
            AND category_type = ?
            AND user_id IS NULL
            AND is_default = TRUE`,
        [category.name, category.type]
      )

      if (existing.length > 0) {
        skipped++
        continue
      }

      await connection.execute(
        `INSERT INTO categories (category_name, category_type, user_id, is_default)
         VALUES (?, ?, NULL, TRUE)`,
        [category.name, category.type]
      )
      console.log(`  ✓  Inserted [${category.type.padEnd(7)}] ${category.name}`)
      inserted++
    }

    const [[summary]] = await connection.execute(
      `SELECT
         COUNT(*) AS total,
         COALESCE(SUM(category_type = 'INCOME'), 0)  AS income_count,
         COALESCE(SUM(category_type = 'EXPENSE'), 0) AS expense_count
       FROM categories
       WHERE user_id IS NULL AND is_default = TRUE`
    )

    console.log(`\n  Inserted: ${inserted}  |  Skipped (already exist): ${skipped}`)
    console.log(`  Predefined categories in DB: ${summary.total} (${summary.income_count} INCOME, ${summary.expense_count} EXPENSE)`)
    console.log('\n=== Seed Complete ===\n')
  } finally {
    connection.release()
    await pool.end()
  }
}

seedCategories().catch(err => {
  console.error('\n  ✗ Seed failed:', err.message, '\n')
  process.exit(1)
})

