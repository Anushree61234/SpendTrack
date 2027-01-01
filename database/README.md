# SpendTrack — Database Schema & Integrity Documentation
## Phase 1.3 & Phase 1.4

---

## Why separate tables?

Imagine storing everything in one giant table:

```
user_name | user_email | category | amount | budget | month
Alice     | alice@...  | Food     | 250.00 | 5000   | Nov
Alice     | alice@...  | Food     | 180.00 | 5000   | Nov
```

Problems:
- **Duplication** — Alice's email and her budget are repeated on every row.
- **Inconsistency** — if Alice changes her email, you must update hundreds of rows.
- **Confusion** — mixing transactions and budgets in one row makes no logical sense.

Using separate tables (**normalization**) solves this:
- Each piece of information is stored once.
- Tables are linked by IDs (foreign keys).
- Changes propagate cleanly.

---

## Database Configuration

| Setting | Value |
|---------|-------|
| Name | `spendtrack_db` |
| MySQL version | 8.0.44 |
| Storage engine | InnoDB |
| Character set | utf8mb4 |
| Collation | utf8mb4_0900_ai_ci |

> **Why utf8mb4?** MySQL's legacy `utf8` only stores 3-byte Unicode characters.
> `utf8mb4` supports the full 4-byte Unicode range including emoji and all international scripts.
> `utf8mb4_0900_ai_ci` means: accent-insensitive (`ai`) and case-insensitive (`ci`) comparisons.

---

## Table 1 — `users`

**Purpose:** Stores registered SpendTrack user accounts.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `user_id` | INT UNSIGNED | PK, AUTO_INCREMENT | Auto-generated unique ID for each user |
| `name` | VARCHAR(100) | NOT NULL | User's display name |
| `email` | VARCHAR(255) | NOT NULL, UNIQUE | Login email — case-insensitive uniqueness |
| `password_hash` | VARCHAR(255) | NOT NULL | bcrypt/argon2 hash — never plaintext |
| `created_at` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | When the account was created |
| `updated_at` | TIMESTAMP | ON UPDATE CURRENT_TIMESTAMP | Auto-updated whenever the row changes |

---

## Table 2 — `categories`

**Purpose:** Stores both global predefined categories (shared by all users) and custom categories (owned by individual users).

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `category_id` | INT UNSIGNED | PK, AUTO_INCREMENT | Auto-generated unique ID |
| `category_name` | VARCHAR(100) | NOT NULL | e.g. "Food", "Salary", "Gym" |
| `category_type` | ENUM | `'INCOME'` or `'EXPENSE'`, NOT NULL | Category classification |
| `user_id` | INT UNSIGNED | NULL, FK → `users.user_id` | `NULL` for predefined, user's ID for custom |
| `is_default` | BOOLEAN | NOT NULL, DEFAULT FALSE | `TRUE` for predefined, `FALSE` for custom |
| `user_scope` | VIRTUAL INT | `AS (IFNULL(user_id, 0)) VIRTUAL` | Discriminator for unique index |
| `created_at` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | When the category was created |

**Unique key:** `uq_categories_name_type_scope` on `(category_name, category_type, user_scope)`.

### Category ownership states

| Row type | `user_id` | `is_default` | `user_scope` | Usable in transactions/budgets? |
|----------|-----------|-------------|-------------|---------------------------------|
| Predefined (global) | `NULL` | `TRUE` | `0` | Yes — all users |
| Custom (active) | `<user_id>` | `FALSE` | `<user_id>` | Yes — owner only |
| Orphaned (user deleted) | `NULL` | `FALSE` | `0` | **No** — blocked by triggers |

> **Why triggers instead of a CHECK constraint for `is_default` / `user_id`?**
> MySQL 8.0 forbids CHECK constraints on columns referenced by a foreign key's referential action (`ON DELETE SET NULL` on `categories.user_id`). Using `BEFORE INSERT` and `BEFORE UPDATE` triggers enforces the exact same rule on explicit writes while remaining compatible with `ON DELETE SET NULL`.

---

## Table 3 — `transactions`

**Purpose:** Stores every income and expense transaction recorded by a user.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `transaction_id` | BIGINT UNSIGNED | PK, AUTO_INCREMENT | Auto-generated ID |
| `user_id` | INT UNSIGNED | NOT NULL, FK → `users.user_id` | Owner of the transaction |
| `category_id` | INT UNSIGNED | NOT NULL, FK → `categories.category_id` | Assigned category |
| `transaction_type` | ENUM | `'INCOME'` or `'EXPENSE'`, NOT NULL | Must match `categories.category_type` |
| `amount` | DECIMAL(12,2) | NOT NULL, `CHECK (amount > 0)` | Exact monetary value |
| `description` | VARCHAR(255) | NULL | Optional note |
| `transaction_date` | DATE | NOT NULL | When the transaction occurred |
| `created_at` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | Entry timestamp |
| `updated_at` | TIMESTAMP | ON UPDATE CURRENT_TIMESTAMP | Auto-updated on change |

**Indexes:**
- `idx_txn_user_date` on `(user_id, transaction_date DESC)` — fast date-range queries per user.
- `idx_txn_category` on `(category_id)` — category-wise reports and JOINs.

---

## Table 4 — `budgets`

**Purpose:** Stores the monthly spending limit a user sets for a specific expense category.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `budget_id` | INT UNSIGNED | PK, AUTO_INCREMENT | Auto-generated budget ID |
| `user_id` | INT UNSIGNED | NOT NULL, FK → `users.user_id` | Budget owner |
| `category_id` | INT UNSIGNED | NOT NULL, FK → `categories.category_id` | Must be an EXPENSE category |
| `amount` | DECIMAL(12,2) | NOT NULL, `CHECK (amount > 0)` | Spending limit |
| `budget_month` | DATE | NOT NULL, `CHECK (DAY(budget_month) = 1)` | First day of target month (`YYYY-MM-01`) |
| `created_at` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | Creation timestamp |
| `updated_at` | TIMESTAMP | ON UPDATE CURRENT_TIMESTAMP | Auto-updated on change |

**Unique key:** `uq_budget_user_cat_month` on `(user_id, category_id, budget_month)`.

---

## Foreign Key Deletion Behaviour & Trade-Offs

| Table.Column | References | ON DELETE | ON UPDATE |
|---|---|---|---|
| `categories.user_id` | `users.user_id` | **SET NULL** | CASCADE |
| `transactions.user_id` | `users.user_id` | **RESTRICT** | CASCADE |
| `transactions.category_id` | `categories.category_id` | **RESTRICT** | CASCADE |
| `budgets.user_id` | `users.user_id` | **CASCADE** | CASCADE |
| `budgets.category_id` | `categories.category_id` | **RESTRICT** | CASCADE |

### Trade-off: `categories.user_id` (`ON DELETE SET NULL` vs `ON DELETE RESTRICT`)

- **Chosen (`ON DELETE SET NULL` + trigger protection):**
  - If a user with no transactions is deleted, their custom categories have `user_id` set to `NULL` while `is_default` stays `FALSE`, and `trg_users_protect_custom_categories` prefixes `[orphaned-<user_id>] ` to `category_name` (preventing unique index collisions on `user_scope = 0`).
  - Ownership triggers on `transactions` and `budgets` require `(is_default = TRUE AND user_id IS NULL)` for global access, so orphaned categories (`is_default = FALSE AND user_id IS NULL`) can **never** be used by other users.
- **Alternative (`ON DELETE RESTRICT`):** Would block deleting any user who ever created a custom category, even if they have zero transactions. Keeping `SET NULL` + strict `is_default` checks is simpler for user cleanup while maintaining complete isolation.

---

## CHECK Constraints Summary (Phase 1.3 + 1.4)

| Table | Constraint | Rule |
|-------|-----------|------|
| `transactions` | `chk_txn_amount_positive` | `amount > 0` |
| `budgets` | `chk_budget_amount_positive` | `amount > 0` |
| `budgets` | `chk_budgets_month_first_day` | `DAY(budget_month) = 1` |

---

## Database Triggers Summary (Phase 1.4)

All triggers raise `SIGNAL SQLSTATE '45000'` on violation:

| Trigger | Table & Timing | Rule Enforced |
|---------|---------------|---------------|
| `trg_categories_consistency_insert` | `categories` BEFORE INSERT | `is_default=TRUE` requires `user_id IS NULL`; `is_default=FALSE` requires `user_id IS NOT NULL` |
| `trg_categories_consistency_update` | `categories` BEFORE UPDATE | Same `is_default`/`user_id` rule, plus blocks changing `category_type` if transactions or budgets reference the category |
| `trg_transactions_type_check_insert` | `transactions` BEFORE INSERT | `transaction_type` must match `categories.category_type` |
| `trg_transactions_type_check_update` | `transactions` BEFORE UPDATE | `transaction_type` must match `categories.category_type` |
| `trg_transactions_category_ownership_insert` | `transactions` BEFORE INSERT | Category must be `(is_default=TRUE AND user_id IS NULL)` or owned by `NEW.user_id` |
| `trg_transactions_category_ownership_update` | `transactions` BEFORE UPDATE | Same ownership & isolation rule |
| `trg_budgets_expense_only_insert` | `budgets` BEFORE INSERT | Category must have `category_type = 'EXPENSE'` |
| `trg_budgets_expense_only_update` | `budgets` BEFORE UPDATE | Category must have `category_type = 'EXPENSE'` |
| `trg_budgets_category_ownership_insert` | `budgets` BEFORE INSERT | Category must be `(is_default=TRUE AND user_id IS NULL)` or owned by `NEW.user_id` |
| `trg_budgets_category_ownership_update` | `budgets` BEFORE UPDATE | Same ownership & isolation rule |
| `trg_users_protect_custom_categories` | `users` BEFORE DELETE | Prefixes custom categories with `[orphaned-<user_id>] ` before `SET NULL` |

---

## How to Run Setup, Migration, Seed, Audit & Tests

```bash
cd backend

npm run db:setup      # Create spendtrack_db (once)
npm run db:schema     # Create tables (database/schema.sql)
npm run db:integrity  # Apply CHECK constraints & triggers (idempotent)
npm run db:seed       # Seed 18 predefined global categories (idempotent)
npm run db:audit          # Inspect live tables, row counts, triggers, CHECKs, FKs
npm run db:test           # Run all 38 database constraint & integrity tests
npm run db:test:analytics # Run analytics SQL validation tests (Phase 1.6)
```

---

## Predefined Categories (Phase 1.5 Seed Data)

SpendTrack ships with **18 global predefined categories** (`user_id = NULL`, `is_default = TRUE`) so new users can immediately record income and expenses without manual setup.

### Income Categories (6)
1. Salary
2. Freelance
3. Investments
4. Business
5. Gifts
6. Other Income

### Expense Categories (12)
1. Food
2. Groceries
3. Transportation
4. Housing
5. Utilities
6. Healthcare
7. Education
8. Entertainment
9. Shopping
10. Travel
11. Personal Care
12. Other Expense

### How Idempotency Works
Running `npm run db:seed` (`backend/scripts/seedCategories.js`) checks whether each predefined category (`category_name`, `category_type`, `user_id IS NULL`, `is_default = TRUE`) already exists before inserting. Repeated runs skip existing categories, never create duplicates (also guarded by `uq_categories_name_type_scope`), and never delete, truncate, or overwrite existing records.

---

## Limitations & Responsibilities for Backend Service Layer (Phase 2+)

1. **Category visibility queries:** Queries fetching available categories for a user must filter:
   `WHERE (is_default = TRUE AND user_id IS NULL) OR user_id = ?`
   so orphaned categories (`is_default = FALSE AND user_id IS NULL`) are never shown in dropdowns.
2. **Friendly error mapping:** Catch MySQL `SQLSTATE '45000'` (`errno 1644`) and `ER_CHECK_CONSTRAINT_VIOLATED` (`errno 3819`) in the API layer and return clean `400 Bad Request` responses.
3. **Soft deletion (optional future enhancement):** If user accounts are archived rather than hard-deleted in the application layer, `deleted_at` columns can be added later without breaking existing constraints.

---

## Analytics SQL Queries & Validation (Phase 1.6)

All analytics queries are stored in `database/analytics.sql` and use parameterized placeholders (`?`) with explicit `user_id` filtering to guarantee user data isolation.

### Queries Implemented

| Query | Purpose | Parameters |
|-------|---------|------------|
| **A. Monthly Income & Expense Summary** | Total income, total expenses, and net savings for a selected month | `(user_id, month_start, month_start)` |
| **B. Monthly Income vs Expense History** | Chronological 12-month income and expense totals for a selected year (includes empty months via `WITH RECURSIVE`) | `(user_id, year)` |
| **C. Category-Wise Expense Breakdown** | Expense total and percentage of total expenses per category for a selected month | `(user_id, month_start, month_start)` |
| **D. Category-Wise Income Breakdown** | Total income per category for a selected month | `(user_id, month_start, month_start)` |
| **E. All-Time Financial Summary** | Cumulative income, expenses, and net savings across all user transactions | `(user_id)` |
| **F. Budget vs Actual Spending** | Budgeted amount, actual spent, remaining budget, and `% used` per budgeted expense category for a selected month | `(user_id, month_start, month_start, user_id, month_start)` |
| **G. Date-Range Transaction Summary** | Total income, expenses, and net savings between inclusive start and end dates | `(user_id, start_date, end_date)` |

### How Calculations Work

- **Monthly vs All-Time Summaries**: Both use conditional `SUM(CASE WHEN transaction_type = ...)` with `COALESCE(..., 0.00)` so empty results return `0.00` instead of `NULL`. Monthly queries filter `transaction_date >= ? AND transaction_date < DATE_ADD(?, INTERVAL 1 MONTH)` (where `?` is `'YYYY-MM-01'`), allowing MySQL to use `idx_txn_user_date`; all-time queries omit the date filter.
- **Category-Wise Breakdowns**: Join `transactions` to `categories` on `category_id` and group by `(c.category_id, c.category_name)`. Expense percentages use `SUM(SUM(t.amount)) OVER ()` with `NULLIF(..., 0)` to prevent division by zero.
- **Budget vs Actual Spending**: Pre-aggregates `transactions` by `category_id` for the target user and month in a derived table before `LEFT JOIN`ing to `budgets` (`b.budget_month = ?`, always `'YYYY-MM-01'`). This prevents `b.amount` from being multiplied when multiple transactions exist in the same category, includes budgeted categories with `0.00` spending, and guards against divide-by-zero with `NULLIF(b.amount, 0)`.

### Running Analytics Validation

```bash
cd backend
npm run db:test:analytics
```

The validation script (`backend/scripts/testAnalytics.js`) wraps temporary users, transactions, and budgets in `START TRANSACTION` / `ROLLBACK` so no test records persist in `spendtrack_db`.
