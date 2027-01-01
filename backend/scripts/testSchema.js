/**
 * SpendTrack Phase 1.3 + Phase 1.4 — Database Constraint & Integrity Test Suite
 *
 * Preserves all 21 Phase 1.3 tests and adds 14+ Phase 1.4 integrity tests.
 * Uses explicit START TRANSACTION / ROLLBACK so no test data remains in spendtrack_db.
 *
 * Run from backend/: npm run db:test
 */

import mysql from 'mysql2/promise'
import dotenv from 'dotenv'

dotenv.config()

const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME } = process.env

let passed = 0
let failed = 0

function pass(label) { console.log(`  PASS ✓  ${label}`); passed++ }
function fail(label, detail) { console.log(`  FAIL ✗  ${label} — ${detail}`); failed++ }

async function expectError(conn, sql, params, errorCode, label) {
  try {
    await conn.execute(sql, params)
    fail(label, `Expected error ${errorCode} but query succeeded`)
  } catch (err) {
    if (err.code === errorCode || err.sqlState === errorCode) {
      pass(label)
    } else {
      fail(label, `Expected ${errorCode} but got ${err.code} (${err.sqlState}): ${err.message}`)
    }
  }
}

async function expectSuccess(conn, sql, params, label) {
  try {
    await conn.execute(sql, params)
    pass(label)
  } catch (err) {
    fail(label, err.message)
  }
}

async function runTests() {
  const conn = await mysql.createConnection({
    host: DB_HOST, port: Number(DB_PORT), user: DB_USER,
    password: DB_PASSWORD, database: DB_NAME,
  })

  console.log('\n=== SpendTrack Phase 1.3 & 1.4 — Database Integrity Tests ===\n')

  // Wrap all tests in a transaction that is ALWAYS rolled back
  await conn.query('START TRANSACTION')

  try {
    // =========================================================================
    // PHASE 1.3 TESTS (21 assertions — preserved)
    // =========================================================================
    console.log('[ Phase 1.3 — users table ]')
    await expectSuccess(conn,
      `INSERT INTO users (name, email, password_hash) VALUES (?,?,?)`,
      ['Alice', 'alice@test.com', '$2b$10$hash_placeholder'],
      '1. Insert valid user')

    const [[{ user_id: aliceId }]] = await conn.execute(
      `SELECT user_id FROM users WHERE email = 'alice@test.com'`)

    await expectError(conn,
      `INSERT INTO users (name, email, password_hash) VALUES (?,?,?)`,
      ['Bob', 'alice@test.com', '$2b$10$another_hash'],
      'ER_DUP_ENTRY', '2. Duplicate email is rejected')

    await expectError(conn,
      `INSERT INTO users (name, email, password_hash) VALUES (?,?,?)`,
      ['Bob', 'ALICE@TEST.COM', '$2b$10$another_hash'],
      'ER_DUP_ENTRY', '3. Email uniqueness is case-insensitive')

    await expectError(conn,
      `INSERT INTO users (name, email, password_hash) VALUES (NULL,?,?)`,
      ['alice@test2.com', '$2b$10$hash'],
      'ER_BAD_NULL_ERROR', '4. name NOT NULL enforced')

    console.log('\n[ Phase 1.3 — categories table (predefined) ]')
    await expectSuccess(conn,
      `INSERT INTO categories (category_name, category_type, user_id, is_default) VALUES (?,?,NULL,TRUE)`,
      ['__Test_Food__', 'EXPENSE'],
      '5. Insert predefined EXPENSE category')

    await expectSuccess(conn,
      `INSERT INTO categories (category_name, category_type, user_id, is_default) VALUES (?,?,NULL,TRUE)`,
      ['__Test_Salary__', 'INCOME'],
      '6. Insert predefined INCOME category')

    await expectError(conn,
      `INSERT INTO categories (category_name, category_type, user_id, is_default) VALUES (?,?,NULL,TRUE)`,
      ['__Test_Food__', 'EXPENSE'],
      'ER_DUP_ENTRY', '7. Duplicate predefined category rejected (user_scope=0 unique)')

    console.log('\n[ Phase 1.3 — categories table (custom) ]')
    await expectSuccess(conn,
      `INSERT INTO categories (category_name, category_type, user_id, is_default) VALUES (?,?,?,FALSE)`,
      ['__Test_Gym__', 'EXPENSE', aliceId],
      '8. Insert custom category for user')

    await expectError(conn,
      `INSERT INTO categories (category_name, category_type, user_id, is_default) VALUES (?,?,?,FALSE)`,
      ['__Test_Gym__', 'EXPENSE', aliceId],
      'ER_DUP_ENTRY', '9. Duplicate custom category for same user rejected')

    await expectError(conn,
      `INSERT INTO categories (category_name, category_type, user_id, is_default) VALUES (?,?,NULL,TRUE)`,
      ['__Test_Bad__', 'NEITHER'],
      'WARN_DATA_TRUNCATED', '10. Invalid category_type ENUM rejected')

    const [[foodCat]] = await conn.execute(
      `SELECT category_id FROM categories WHERE category_name='__Test_Food__' AND category_type='EXPENSE'`)
    const foodId = foodCat.category_id

    const [[salaryCat]] = await conn.execute(
      `SELECT category_id FROM categories WHERE category_name='__Test_Salary__' AND category_type='INCOME'`)
    const salaryId = salaryCat.category_id

    const [[aliceGymCat]] = await conn.execute(
      `SELECT category_id FROM categories WHERE category_name='__Test_Gym__' AND user_id=?`, [aliceId])
    const aliceGymId = aliceGymCat.category_id

    console.log('\n[ Phase 1.3 — transactions table ]')
    await expectSuccess(conn,
      `INSERT INTO transactions (user_id, category_id, transaction_type, amount, transaction_date)
       VALUES (?,?,?,?,?)`,
      [aliceId, foodId, 'EXPENSE', '1250.50', '2026-11-01'],
      '11. Insert valid transaction')

    await expectError(conn,
      `INSERT INTO transactions (user_id, category_id, transaction_type, amount, transaction_date)
       VALUES (?,?,?,?,?)`,
      [aliceId, foodId, 'EXPENSE', '-100.00', '2026-11-01'],
      'ER_CHECK_CONSTRAINT_VIOLATED', '12. Negative amount rejected by CHECK constraint')

    await expectError(conn,
      `INSERT INTO transactions (user_id, category_id, transaction_type, amount, transaction_date)
       VALUES (?,?,?,?,?)`,
      [aliceId, foodId, 'EXPENSE', '0.00', '2026-11-01'],
      'ER_CHECK_CONSTRAINT_VIOLATED', '13. Zero amount rejected by CHECK constraint')

    await expectError(conn,
      `INSERT INTO transactions (user_id, category_id, transaction_type, amount, transaction_date)
       VALUES (?,?,?,?,?)`,
      [999999, foodId, 'EXPENSE', '100.00', '2026-11-01'],
      'ER_NO_REFERENCED_ROW_2', '14. FK rejects transaction for non-existent user')

    await expectError(conn,
      `INSERT INTO transactions (user_id, category_id, transaction_type, amount, transaction_date)
       VALUES (?,?,?,?,?)`,
      [aliceId, 999999, 'EXPENSE', '100.00', '2026-11-01'],
      'ER_NO_REFERENCED_ROW_2', '15. FK rejects transaction for non-existent category')

    console.log('\n[ Phase 1.3 — budgets table ]')
    await expectSuccess(conn,
      `INSERT INTO budgets (user_id, category_id, amount, budget_month) VALUES (?,?,?,?)`,
      [aliceId, foodId, '5000.00', '2026-11-01'],
      '16. Insert valid budget')

    await expectError(conn,
      `INSERT INTO budgets (user_id, category_id, amount, budget_month) VALUES (?,?,?,?)`,
      [aliceId, foodId, '6000.00', '2026-11-01'],
      'ER_DUP_ENTRY', '17. Duplicate budget (same user+category+month) rejected')

    await expectError(conn,
      `INSERT INTO budgets (user_id, category_id, amount, budget_month) VALUES (?,?,?,?)`,
      [aliceId, foodId, '-500.00', '2026-12-01'],
      'ER_CHECK_CONSTRAINT_VIOLATED', '18. Negative budget amount rejected')

    await expectSuccess(conn,
      `INSERT INTO budgets (user_id, category_id, amount, budget_month) VALUES (?,?,?,?)`,
      [aliceId, foodId, '5500.00', '2026-12-01'],
      '19. Different month allows new budget for same user+category')

    console.log('\n[ Phase 1.3 — FK deletion policy ]')
    await expectError(conn,
      `DELETE FROM categories WHERE category_id = ?`,
      [foodId],
      'ER_ROW_IS_REFERENCED_2', '20. RESTRICT blocks deletion of category with transactions')

    await expectError(conn,
      `DELETE FROM users WHERE user_id = ?`,
      [aliceId],
      'ER_ROW_IS_REFERENCED_2', '21. RESTRICT blocks deletion of user with transactions')

    // =========================================================================
    // PHASE 1.4 TESTS (14 new integrity tests)
    // =========================================================================
    console.log('\n[ Phase 1.4 — Transaction & Category Type Consistency ]')

    // Create a second user (Bob) and a third user (Charlie, with no transactions for orphan test)
    await conn.execute(
      `INSERT INTO users (name, email, password_hash) VALUES (?,?,?)`,
      ['Bob', 'bob@test.com', '$2b$10$hash_placeholder'])
    const [[{ user_id: bobId }]] = await conn.execute(
      `SELECT user_id FROM users WHERE email = 'bob@test.com'`)

    await conn.execute(
      `INSERT INTO categories (category_name, category_type, user_id, is_default) VALUES (?,?,?,FALSE)`,
      ['__Test_BobPets__', 'EXPENSE', bobId])
    const [[{ category_id: bobPetsId }]] = await conn.execute(
      `SELECT category_id FROM categories WHERE category_name='__Test_BobPets__' AND user_id=?`, [bobId])

    // Test 1: Valid income transaction with income category
    await expectSuccess(conn,
      `INSERT INTO transactions (user_id, category_id, transaction_type, amount, transaction_date)
       VALUES (?,?,?,?,?)`,
      [aliceId, salaryId, 'INCOME', '65000.00', '2026-11-01'],
      '22. Valid INCOME transaction with INCOME category')

    // Test 2: Valid expense transaction with expense category (user's own custom category)
    await expectSuccess(conn,
      `INSERT INTO transactions (user_id, category_id, transaction_type, amount, transaction_date)
       VALUES (?,?,?,?,?)`,
      [aliceId, aliceGymId, 'EXPENSE', '1500.00', '2026-11-02'],
      '23. Valid EXPENSE transaction with own custom EXPENSE category')

    // Test 3: Income transaction with expense category rejected
    await expectError(conn,
      `INSERT INTO transactions (user_id, category_id, transaction_type, amount, transaction_date)
       VALUES (?,?,?,?,?)`,
      [aliceId, foodId, 'INCOME', '500.00', '2026-11-02'],
      '45000', '24. INCOME transaction with EXPENSE category rejected')

    // Test 4: Expense transaction with income category rejected
    await expectError(conn,
      `INSERT INTO transactions (user_id, category_id, transaction_type, amount, transaction_date)
       VALUES (?,?,?,?,?)`,
      [aliceId, salaryId, 'EXPENSE', '500.00', '2026-11-02'],
      '45000', '25. EXPENSE transaction with INCOME category rejected')

    // Test 5: Invalid transaction update rejected (changing category to incompatible type)
    const [[aliceTxn]] = await conn.execute(
      `SELECT transaction_id FROM transactions WHERE user_id=? AND category_id=? LIMIT 1`,
      [aliceId, foodId])
    await expectError(conn,
      `UPDATE transactions SET category_id = ? WHERE transaction_id = ?`,
      [salaryId, aliceTxn.transaction_id],
      '45000', '26. Updating transaction to incompatible category rejected')

    console.log('\n[ Phase 1.4 — Category Ownership & Global Isolation ]')

    // Test 6: User A cannot use User B's custom category in a transaction
    await expectError(conn,
      `INSERT INTO transactions (user_id, category_id, transaction_type, amount, transaction_date)
       VALUES (?,?,?,?,?)`,
      [aliceId, bobPetsId, 'EXPENSE', '250.00', '2026-11-03'],
      '45000', '27. User A cannot use User B custom category in transaction')

    // Test 7: Genuine predefined categories can be used by all users (Bob uses predefined Food)
    await expectSuccess(conn,
      `INSERT INTO transactions (user_id, category_id, transaction_type, amount, transaction_date)
       VALUES (?,?,?,?,?)`,
      [bobId, foodId, 'EXPENSE', '320.00', '2026-11-03'],
      '28. Genuine predefined category usable by all users')

    console.log('\n[ Phase 1.4 — Budget Integrity & Ownership ]')

    // Test 8: User A cannot use User B's custom category for a budget
    await expectError(conn,
      `INSERT INTO budgets (user_id, category_id, amount, budget_month) VALUES (?,?,?,?)`,
      [aliceId, bobPetsId, '2000.00', '2026-11-01'],
      '45000', '29. User A cannot use User B custom category in budget')

    // Test 9: Budget with INCOME category rejected
    await expectError(conn,
      `INSERT INTO budgets (user_id, category_id, amount, budget_month) VALUES (?,?,?,?)`,
      [aliceId, salaryId, '10000.00', '2026-11-01'],
      '45000', '30. Budget with INCOME category rejected')

    // Test 10: Invalid budget update rejected (updating budget to INCOME category)
    const [[aliceBudget]] = await conn.execute(
      `SELECT budget_id FROM budgets WHERE user_id=? AND category_id=? LIMIT 1`,
      [aliceId, foodId])
    await expectError(conn,
      `UPDATE budgets SET category_id = ? WHERE budget_id = ?`,
      [salaryId, aliceBudget.budget_id],
      '45000', '31. Updating budget to INCOME category rejected')

    console.log('\n[ Phase 1.4 — Category Consistency & Budget Month ]')

    // Test 11: Invalid category ownership combinations rejected
    await expectError(conn,
      `INSERT INTO categories (category_name, category_type, user_id, is_default) VALUES (?,?,?,TRUE)`,
      ['__Test_BadDefault__', 'EXPENSE', aliceId],
      '45000', '32a. is_default=TRUE with non-NULL user_id rejected')

    await expectError(conn,
      `INSERT INTO categories (category_name, category_type, user_id, is_default) VALUES (?,?,NULL,FALSE)`,
      ['__Test_BadCustom__', 'EXPENSE'],
      '45000', '32b. is_default=FALSE with NULL user_id rejected')

    // Test 12: Invalid budget month rejected (not 1st of month)
    await expectError(conn,
      `INSERT INTO budgets (user_id, category_id, amount, budget_month) VALUES (?,?,?,?)`,
      [aliceId, aliceGymId, '2000.00', '2026-11-15'],
      'ER_CHECK_CONSTRAINT_VIOLATED', '33. Non-first-of-month budget_month rejected')

    // Test 13: Valid first-of-month budget accepted
    await expectSuccess(conn,
      `INSERT INTO budgets (user_id, category_id, amount, budget_month) VALUES (?,?,?,?)`,
      [aliceId, aliceGymId, '2000.00', '2026-11-01'],
      '34. Valid first-of-month budget accepted')

    console.log('\n[ Phase 1.4 — Orphaned Category Protection ]')

    // Test 14: Orphaned categories cannot become globally accessible
    // Create Charlie (no transactions) with a custom category, then delete Charlie.
    // ON DELETE SET NULL turns user_id = NULL while is_default stays FALSE.
    // Ownership triggers must still reject Alice trying to use Charlie's orphaned category.
    await conn.execute(
      `INSERT INTO users (name, email, password_hash) VALUES (?,?,?)`,
      ['Charlie', 'charlie@test.com', '$2b$10$hash_placeholder'])
    const [[{ user_id: charlieId }]] = await conn.execute(
      `SELECT user_id FROM users WHERE email = 'charlie@test.com'`)

    await conn.execute(
      `INSERT INTO categories (category_name, category_type, user_id, is_default) VALUES (?,?,?,FALSE)`,
      ['__Test_CharlieHobby__', 'EXPENSE', charlieId])
    const [[{ category_id: charlieCatId }]] = await conn.execute(
      `SELECT category_id FROM categories WHERE category_name='__Test_CharlieHobby__' AND user_id=?`, [charlieId])

    await conn.execute(`DELETE FROM users WHERE user_id = ?`, [charlieId])

    await expectError(conn,
      `INSERT INTO transactions (user_id, category_id, transaction_type, amount, transaction_date)
       VALUES (?,?,?,?,?)`,
      [aliceId, charlieCatId, 'EXPENSE', '100.00', '2026-11-04'],
      '45000', '35a. Orphaned category cannot be used in transactions by other users')

    await expectError(conn,
      `INSERT INTO budgets (user_id, category_id, amount, budget_month) VALUES (?,?,?,?)`,
      [aliceId, charlieCatId, '1000.00', '2026-11-01'],
      '45000', '35b. Orphaned category cannot be used in budgets by other users')

    // Test 15 (extra): Changing category_type while referenced by transactions rejected
    await expectError(conn,
      `UPDATE categories SET category_type = 'INCOME' WHERE category_id = ?`,
      [foodId],
      '45000', '36. Changing category_type while referenced by transactions rejected')

  } finally {
    await conn.query('ROLLBACK')
    console.log('\n  ↩  Transaction rolled back — database is clean\n')
    await conn.end()
  }

  console.log(`=== Results: ${passed} passed, ${failed} failed ===\n`)
  if (failed > 0) process.exit(1)
}

runTests().catch(err => {
  console.error('Test runner error:', err.message)
  process.exit(1)
})
