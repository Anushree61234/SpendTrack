/**
 * SpendTrack Phase 1.6 — Analytics SQL Validation Script
 *
 * Validates all 7 analytics queries (A–G) against controlled temporary data
 * inside a transaction that is ALWAYS rolled back.
 *
 * Run from backend/: npm run db:test:analytics
 */

import pool from '../config/db.js'

let passed = 0
let failed = 0

function assertEq(label, actual, expected) {
  const act = typeof expected === 'number' ? Number(actual) : actual
  if (act === expected) {
    console.log(`  PASS ✓  ${label}`)
    passed++
  } else {
    console.log(`  FAIL ✗  ${label} — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
    failed++
  }
}

function assertDecimal(label, actual, expectedNum) {
  const actNum = Number(actual)
  if (Math.abs(actNum - expectedNum) < 0.001) {
    console.log(`  PASS ✓  ${label} (${actNum.toFixed(2)})`)
    passed++
  } else {
    console.log(`  FAIL ✗  ${label} — expected ${expectedNum.toFixed(2)}, got ${actual}`)
    failed++
  }
}

// ── SQL Queries (matching database/analytics.sql) ────────────────────────────

const SQL_MONTHLY_SUMMARY = `
  SELECT
    COALESCE(SUM(CASE WHEN transaction_type = 'INCOME'  THEN amount ELSE 0 END), 0.00)       AS total_income,
    COALESCE(SUM(CASE WHEN transaction_type = 'EXPENSE' THEN amount ELSE 0 END), 0.00)       AS total_expenses,
    COALESCE(SUM(CASE WHEN transaction_type = 'INCOME'  THEN amount ELSE -amount END), 0.00) AS net_savings
  FROM transactions
  WHERE user_id = ?
    AND transaction_date >= ?
    AND transaction_date < DATE_ADD(?, INTERVAL 1 MONTH)
`

const SQL_YEARLY_HISTORY = `
  WITH RECURSIVE months AS (
    SELECT 1 AS month_num
    UNION ALL
    SELECT month_num + 1 FROM months WHERE month_num < 12
  )
  SELECT
    m.month_num,
    COALESCE(SUM(CASE WHEN t.transaction_type = 'INCOME'  THEN t.amount ELSE 0 END), 0.00) AS total_income,
    COALESCE(SUM(CASE WHEN t.transaction_type = 'EXPENSE' THEN t.amount ELSE 0 END), 0.00) AS total_expenses
  FROM months m
  LEFT JOIN transactions t
    ON t.user_id = ?
   AND YEAR(t.transaction_date) = ?
   AND MONTH(t.transaction_date) = m.month_num
  GROUP BY m.month_num
  ORDER BY m.month_num ASC
`

const SQL_EXPENSE_BREAKDOWN = `
  SELECT
    c.category_id,
    c.category_name,
    COALESCE(SUM(t.amount), 0.00) AS total_spent,
    ROUND(
      COALESCE(
        (SUM(t.amount) / NULLIF(SUM(SUM(t.amount)) OVER (), 0)) * 100,
        0.00
      ),
      2
    ) AS percentage_of_total
  FROM transactions t
  INNER JOIN categories c
    ON c.category_id = t.category_id
  WHERE t.user_id = ?
    AND t.transaction_type = 'EXPENSE'
    AND t.transaction_date >= ?
    AND t.transaction_date < DATE_ADD(?, INTERVAL 1 MONTH)
  GROUP BY c.category_id, c.category_name
  ORDER BY total_spent DESC, c.category_name ASC
`

const SQL_INCOME_BREAKDOWN = `
  SELECT
    c.category_id,
    c.category_name,
    COALESCE(SUM(t.amount), 0.00) AS total_income
  FROM transactions t
  INNER JOIN categories c
    ON c.category_id = t.category_id
  WHERE t.user_id = ?
    AND t.transaction_type = 'INCOME'
    AND t.transaction_date >= ?
    AND t.transaction_date < DATE_ADD(?, INTERVAL 1 MONTH)
  GROUP BY c.category_id, c.category_name
  ORDER BY total_income DESC, c.category_name ASC
`

const SQL_ALL_TIME_SUMMARY = `
  SELECT
    COALESCE(SUM(CASE WHEN transaction_type = 'INCOME'  THEN amount ELSE 0 END), 0.00)       AS total_income,
    COALESCE(SUM(CASE WHEN transaction_type = 'EXPENSE' THEN amount ELSE 0 END), 0.00)       AS total_expenses,
    COALESCE(SUM(CASE WHEN transaction_type = 'INCOME'  THEN amount ELSE -amount END), 0.00) AS net_savings
  FROM transactions
  WHERE user_id = ?
`

const SQL_BUDGET_VS_ACTUAL = `
  SELECT
    c.category_id,
    c.category_name,
    b.amount                                    AS budget_amount,
    COALESCE(t.actual_spent, 0.00)              AS actual_spent,
    (b.amount - COALESCE(t.actual_spent, 0.00)) AS remaining_budget,
    ROUND(
      COALESCE((COALESCE(t.actual_spent, 0.00) / NULLIF(b.amount, 0)) * 100, 0.00),
      2
    )                                           AS percentage_used
  FROM budgets b
  INNER JOIN categories c
    ON c.category_id = b.category_id
  LEFT JOIN (
    SELECT
      category_id,
      SUM(amount) AS actual_spent
    FROM transactions
    WHERE user_id = ?
      AND transaction_type = 'EXPENSE'
      AND transaction_date >= ?
      AND transaction_date < DATE_ADD(?, INTERVAL 1 MONTH)
    GROUP BY category_id
  ) t
    ON t.category_id = b.category_id
  WHERE b.user_id = ?
    AND b.budget_month = ?
    AND c.category_type = 'EXPENSE'
  ORDER BY c.category_name ASC
`

const SQL_DATE_RANGE_SUMMARY = `
  SELECT
    COALESCE(SUM(CASE WHEN transaction_type = 'INCOME'  THEN amount ELSE 0 END), 0.00)       AS total_income,
    COALESCE(SUM(CASE WHEN transaction_type = 'EXPENSE' THEN amount ELSE 0 END), 0.00)       AS total_expenses,
    COALESCE(SUM(CASE WHEN transaction_type = 'INCOME'  THEN amount ELSE -amount END), 0.00) AS net_savings
  FROM transactions
  WHERE user_id = ?
    AND transaction_date BETWEEN ? AND ?
`

async function runTests() {
  const conn = await pool.getConnection()

  console.log('\n=== SpendTrack Phase 1.6 — Analytics SQL Validation ===\n')

  await conn.query('START TRANSACTION')

  try {
    // ── Setup temporary users (Alice & Bob for isolation testing) ────────────
    await conn.execute(
      `INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)`,
      ['Analytics Alice', 'analytics.alice@test.com', '$2b$10$placeholder']
    )
    const [[{ user_id: aliceId }]] = await conn.execute(
      `SELECT user_id FROM users WHERE email = 'analytics.alice@test.com'`
    )

    await conn.execute(
      `INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)`,
      ['Analytics Bob', 'analytics.bob@test.com', '$2b$10$placeholder']
    )
    const [[{ user_id: bobId }]] = await conn.execute(
      `SELECT user_id FROM users WHERE email = 'analytics.bob@test.com'`
    )

    // ── Lookup existing predefined categories ────────────────────────────────
    const [cats] = await conn.execute(
      `SELECT category_id, category_name, category_type
         FROM categories
        WHERE user_id IS NULL AND is_default = TRUE`
    )
    const catId = (name, type) => {
      const found = cats.find(c => c.category_name === name && c.category_type === type)
      if (!found) throw new Error(`Missing predefined category: ${name} (${type})`)
      return found.category_id
    }

    const salaryId    = catId('Salary', 'INCOME')
    const freelanceId = catId('Freelance', 'INCOME')
    const foodId      = catId('Food', 'EXPENSE')
    const travelId    = catId('Travel', 'EXPENSE')
    const shoppingId  = catId('Shopping', 'EXPENSE')

    // ── Insert controlled transactions for Alice ─────────────────────────────
    // November 2026:
    //   INCOME:  Salary 1000.00 + Freelance 500.00 = 1500.00
    //   EXPENSE: Food 200.00 + Food 100.00 (= 300.00) + Travel 100.00 = 400.00
    //   (Food has 2 txns -> tests no budget duplication! Travel has no budget!)
    //   Net Nov: 1500.00 - 400.00 = 1100.00
    // December 2026:
    //   INCOME:  Salary 2000.00
    //   EXPENSE: Shopping 500.00
    //   Net Dec: 2000.00 - 500.00 = 1500.00
    // All-time Alice:
    //   INCOME: 3500.00 | EXPENSE: 900.00 | NET: 2600.00
    const aliceTxns = [
      [aliceId, salaryId,    'INCOME',  '1000.00', '2026-11-01'],
      [aliceId, freelanceId, 'INCOME',   '500.00', '2026-11-10'],
      [aliceId, foodId,      'EXPENSE',  '200.00', '2026-11-05'],
      [aliceId, foodId,      'EXPENSE',  '100.00', '2026-11-15'],
      [aliceId, travelId,    'EXPENSE',  '100.00', '2026-11-20'],
      [aliceId, salaryId,    'INCOME',  '2000.00', '2026-12-01'],
      [aliceId, shoppingId,  'EXPENSE',  '500.00', '2026-12-10'],
    ]
    for (const t of aliceTxns) {
      await conn.execute(
        `INSERT INTO transactions (user_id, category_id, transaction_type, amount, transaction_date)
         VALUES (?, ?, ?, ?, ?)`,
        t
      )
    }

    // Insert Bob's transaction in Nov 2026 to verify user isolation
    await conn.execute(
      `INSERT INTO transactions (user_id, category_id, transaction_type, amount, transaction_date)
       VALUES (?, ?, ?, ?, ?)`,
      [bobId, salaryId, 'INCOME', '9999.00', '2026-11-05']
    )

    // ── Insert budgets for Alice in Nov 2026 ─────────────────────────────────
    // Food:     budget 400.00 (spent 300.00 -> remaining 100.00, 75.00%)
    // Shopping: budget 200.00 (spent 0.00   -> remaining 200.00,  0.00% — no spending!)
    // Note: Travel has spending (100.00) but NO budget!
    await conn.execute(
      `INSERT INTO budgets (user_id, category_id, amount, budget_month) VALUES (?, ?, ?, ?)`,
      [aliceId, foodId, '400.00', '2026-11-01']
    )
    await conn.execute(
      `INSERT INTO budgets (user_id, category_id, amount, budget_month) VALUES (?, ?, ?, ?)`,
      [aliceId, shoppingId, '200.00', '2026-11-01']
    )
    // Bob's budget in Nov 2026 (must not leak into Alice's results)
    await conn.execute(
      `INSERT INTO budgets (user_id, category_id, amount, budget_month) VALUES (?, ?, ?, ?)`,
      [bobId, foodId, '8888.00', '2026-11-01']
    )

    // ── A. Monthly Income and Expense Summary ────────────────────────────────
    console.log('[ A. Monthly Income and Expense Summary ]')
    const [[novSummary]] = await conn.execute(SQL_MONTHLY_SUMMARY, [aliceId, '2026-11-01', '2026-11-01'])
    assertDecimal('Nov total_income', novSummary.total_income, 1500.00)
    assertDecimal('Nov total_expenses', novSummary.total_expenses, 400.00)
    assertDecimal('Nov net_savings', novSummary.net_savings, 1100.00)

    const [[emptyMonth]] = await conn.execute(SQL_MONTHLY_SUMMARY, [aliceId, '2026-01-01', '2026-01-01'])
    assertDecimal('Empty month (Jan) total_income', emptyMonth.total_income, 0.00)
    assertDecimal('Empty month (Jan) total_expenses', emptyMonth.total_expenses, 0.00)
    assertDecimal('Empty month (Jan) net_savings', emptyMonth.net_savings, 0.00)

    // ── B. Monthly Income vs Expense History (2026) ──────────────────────────
    console.log('\n[ B. Monthly Income vs Expense History ]')
    const [history] = await conn.execute(SQL_YEARLY_HISTORY, [aliceId, 2026])
    assertEq('Returns all 12 months', history.length, 12)
    assertEq('Month 1 is January (chronological)', history[0].month_num, 1)
    assertDecimal('Jan (no txns) income', history[0].total_income, 0.00)
    assertDecimal('Nov (month 11) income', history[10].total_income, 1500.00)
    assertDecimal('Nov (month 11) expenses', history[10].total_expenses, 400.00)
    assertDecimal('Dec (month 12) income', history[11].total_income, 2000.00)
    assertDecimal('Dec (month 12) expenses', history[11].total_expenses, 500.00)

    // ── C. Category-Wise Expense Breakdown (Nov 2026) ────────────────────────
    console.log('\n[ C. Category-Wise Expense Breakdown ]')
    const [expBreakdown] = await conn.execute(SQL_EXPENSE_BREAKDOWN, [aliceId, '2026-11-01', '2026-11-01'])
    assertEq('2 expense categories in Nov', expBreakdown.length, 2)
    assertEq('Top expense category is Food', expBreakdown[0].category_name, 'Food')
    assertDecimal('Food total_spent', expBreakdown[0].total_spent, 300.00)
    assertDecimal('Food percentage_of_total (300/400)', expBreakdown[0].percentage_of_total, 75.00)
    assertEq('Second expense category is Travel', expBreakdown[1].category_name, 'Travel')
    assertDecimal('Travel total_spent', expBreakdown[1].total_spent, 100.00)
    assertDecimal('Travel percentage_of_total (100/400)', expBreakdown[1].percentage_of_total, 25.00)

    // ── D. Category-Wise Income Breakdown (Nov 2026) ─────────────────────────
    console.log('\n[ D. Category-Wise Income Breakdown ]')
    const [incBreakdown] = await conn.execute(SQL_INCOME_BREAKDOWN, [aliceId, '2026-11-01', '2026-11-01'])
    assertEq('2 income categories in Nov', incBreakdown.length, 2)
    assertEq('Top income category is Salary', incBreakdown[0].category_name, 'Salary')
    assertDecimal('Salary total_income', incBreakdown[0].total_income, 1000.00)
    assertEq('Second income category is Freelance', incBreakdown[1].category_name, 'Freelance')
    assertDecimal('Freelance total_income', incBreakdown[1].total_income, 500.00)

    // ── E. All-Time Financial Summary ────────────────────────────────────────
    console.log('\n[ E. All-Time Financial Summary ]')
    const [[allTime]] = await conn.execute(SQL_ALL_TIME_SUMMARY, [aliceId])
    assertDecimal('Alice all-time total_income', allTime.total_income, 3500.00)
    assertDecimal('Alice all-time total_expenses', allTime.total_expenses, 900.00)
    assertDecimal('Alice all-time net_savings', allTime.net_savings, 2600.00)

    // ── F. Budget vs Actual Spending (Nov 2026) ──────────────────────────────
    console.log('\n[ F. Budget vs Actual Spending ]')
    const [budgetVsActual] = await conn.execute(
      SQL_BUDGET_VS_ACTUAL,
      [aliceId, '2026-11-01', '2026-11-01', aliceId, '2026-11-01']
    )
    assertEq('2 budgeted categories returned (sorted alphabetically)', budgetVsActual.length, 2)

    const foodRow = budgetVsActual[0]
    assertEq('First row is Food', foodRow.category_name, 'Food')
    assertDecimal('Food budget_amount (no join duplication)', foodRow.budget_amount, 400.00)
    assertDecimal('Food actual_spent (200+100)', foodRow.actual_spent, 300.00)
    assertDecimal('Food remaining_budget', foodRow.remaining_budget, 100.00)
    assertDecimal('Food percentage_used', foodRow.percentage_used, 75.00)

    const shoppingRow = budgetVsActual[1]
    assertEq('Second row is Shopping (0 spending)', shoppingRow.category_name, 'Shopping')
    assertDecimal('Shopping budget_amount', shoppingRow.budget_amount, 200.00)
    assertDecimal('Shopping actual_spent', shoppingRow.actual_spent, 0.00)
    assertDecimal('Shopping remaining_budget', shoppingRow.remaining_budget, 200.00)
    assertDecimal('Shopping percentage_used', shoppingRow.percentage_used, 0.00)

    // ── G. Date-Range Transaction Summary (Inclusive) ────────────────────────
    console.log('\n[ G. Date-Range Transaction Summary ]')
    const [[rangeSummary]] = await conn.execute(SQL_DATE_RANGE_SUMMARY, [aliceId, '2026-11-05', '2026-11-20'])
    // Nov 5 (Food 200), Nov 10 (Freelance 500), Nov 15 (Food 100), Nov 20 (Travel 100)
    // Excludes Nov 1 (Salary 1000) and Dec transactions
    assertDecimal('Inclusive range total_income', rangeSummary.total_income, 500.00)
    assertDecimal('Inclusive range total_expenses', rangeSummary.total_expenses, 400.00)
    assertDecimal('Inclusive range net_savings', rangeSummary.net_savings, 100.00)

    // ── User Data Isolation Check ────────────────────────────────────────────
    console.log('\n[ User Isolation ]')
    const [[bobSummary]] = await conn.execute(SQL_ALL_TIME_SUMMARY, [bobId])
    assertDecimal('Bob all-time total_income (isolated from Alice)', bobSummary.total_income, 9999.00)
    assertDecimal('Bob all-time total_expenses (isolated from Alice)', bobSummary.total_expenses, 0.00)

  } finally {
    await conn.query('ROLLBACK')
    console.log('\n  ↩  Transaction rolled back — database is clean\n')
    conn.release()
    await pool.end()
  }

  console.log(`=== Results: ${passed} passed, ${failed} failed ===\n`)
  if (failed > 0) process.exit(1)
}

runTests().catch(err => {
  console.error('Analytics test error:', err.message)
  process.exit(1)
})

