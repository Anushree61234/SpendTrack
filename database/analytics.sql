-- =============================================================================
-- SpendTrack — Analytics SQL Queries
-- Phase 1.6: SQL Validation & Documentation
--
-- MySQL 8.0.44 | Raw SQL with parameterized placeholders (?)
--
-- Security & Data Isolation:
--   Every query filters explicitly by user_id so one user can never access
--   another user's transactions or budgets.
--
-- Date Parameters Convention:
--   - ? (month_start) is always the first day of the target month ('YYYY-MM-01'),
--     matching budgets.budget_month (enforced by chk_budgets_month_first_day).
--   - Month range filters use:
--       transaction_date >= ? AND transaction_date < DATE_ADD(?, INTERVAL 1 MONTH)
--     so MySQL can use the composite index idx_txn_user_date.
-- =============================================================================

USE spendtrack_db;


-- =============================================================================
-- A. MONTHLY INCOME AND EXPENSE SUMMARY
--
-- Parameters:
--   1. user_id     (INT UNSIGNED)
--   2. month_start (DATE, 'YYYY-MM-01')
--   3. month_start (DATE, 'YYYY-MM-01')
--
-- Returns 1 row: total_income, total_expenses, net_savings (0.00 if empty).
-- =============================================================================

SELECT
  COALESCE(SUM(CASE WHEN transaction_type = 'INCOME'  THEN amount ELSE 0 END), 0.00)     AS total_income,
  COALESCE(SUM(CASE WHEN transaction_type = 'EXPENSE' THEN amount ELSE 0 END), 0.00)     AS total_expenses,
  COALESCE(SUM(CASE WHEN transaction_type = 'INCOME'  THEN amount ELSE -amount END), 0.00) AS net_savings
FROM transactions
WHERE user_id = ?
  AND transaction_date >= ?
  AND transaction_date < DATE_ADD(?, INTERVAL 1 MONTH);


-- =============================================================================
-- B. MONTHLY INCOME VS EXPENSE HISTORY (BY YEAR)
--
-- Parameters:
--   1. user_id (INT UNSIGNED)
--   2. year    (INT, e.g. 2026)
--
-- Returns 12 rows (month_num 1..12) sorted chronologically, including months
-- with zero transactions.
-- =============================================================================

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
ORDER BY m.month_num ASC;


-- =============================================================================
-- C. CATEGORY-WISE EXPENSE BREAKDOWN (SELECTED MONTH)
--
-- Parameters:
--   1. user_id     (INT UNSIGNED)
--   2. month_start (DATE, 'YYYY-MM-01')
--   3. month_start (DATE, 'YYYY-MM-01')
--
-- Returns EXPENSE categories with spending in the selected month, ordered
-- highest spending first. Uses NULLIF to prevent division by zero.
-- =============================================================================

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
ORDER BY total_spent DESC, c.category_name ASC;


-- =============================================================================
-- D. CATEGORY-WISE INCOME BREAKDOWN (SELECTED MONTH)
--
-- Parameters:
--   1. user_id     (INT UNSIGNED)
--   2. month_start (DATE, 'YYYY-MM-01')
--   3. month_start (DATE, 'YYYY-MM-01')
--
-- Returns INCOME categories with income in the selected month.
-- =============================================================================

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
ORDER BY total_income DESC, c.category_name ASC;


-- =============================================================================
-- E. ALL-TIME FINANCIAL SUMMARY
--
-- Parameters:
--   1. user_id (INT UNSIGNED)
--
-- Returns 1 row across all transactions for the user:
-- total_income, total_expenses, net_savings.
-- =============================================================================

SELECT
  COALESCE(SUM(CASE WHEN transaction_type = 'INCOME'  THEN amount ELSE 0 END), 0.00)     AS total_income,
  COALESCE(SUM(CASE WHEN transaction_type = 'EXPENSE' THEN amount ELSE 0 END), 0.00)     AS total_expenses,
  COALESCE(SUM(CASE WHEN transaction_type = 'INCOME'  THEN amount ELSE -amount END), 0.00) AS net_savings
FROM transactions
WHERE user_id = ?;


-- =============================================================================
-- F. BUDGET VS ACTUAL SPENDING (SELECTED MONTH)
--
-- Parameters:
--   1. user_id     (INT UNSIGNED)  — for transactions subquery
--   2. month_start (DATE, 'YYYY-MM-01')
--   3. month_start (DATE, 'YYYY-MM-01')
--   4. user_id     (INT UNSIGNED)  — for budgets outer query
--   5. month_start (DATE, 'YYYY-MM-01') — matches budgets.budget_month
--
-- Pre-aggregates transactions by category_id before joining to budgets so
-- multiple transactions in one category never duplicate budget_amount.
-- Includes budgeted EXPENSE categories even when actual_spent is 0.00.
-- =============================================================================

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
ORDER BY c.category_name ASC;


-- =============================================================================
-- G. DATE-RANGE TRANSACTION SUMMARY (INCLUSIVE)
--
-- Parameters:
--   1. user_id    (INT UNSIGNED)
--   2. start_date (DATE, 'YYYY-MM-DD')
--   3. end_date   (DATE, 'YYYY-MM-DD')
--
-- Returns 1 row: total_income, total_expenses, net_savings within [start, end].
-- =============================================================================

SELECT
  COALESCE(SUM(CASE WHEN transaction_type = 'INCOME'  THEN amount ELSE 0 END), 0.00)     AS total_income,
  COALESCE(SUM(CASE WHEN transaction_type = 'EXPENSE' THEN amount ELSE 0 END), 0.00)     AS total_expenses,
  COALESCE(SUM(CASE WHEN transaction_type = 'INCOME'  THEN amount ELSE -amount END), 0.00) AS net_savings
FROM transactions
WHERE user_id = ?
  AND transaction_date BETWEEN ? AND ?;

