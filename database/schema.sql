-- =============================================================================
-- SpendTrack — Database Schema
-- Phase 1.3 (Initial Tables) + Phase 1.4 (Integrity Constraints)
--
-- MySQL 8.0.44 | Engine: InnoDB | Charset: utf8mb4 | Collation: utf8mb4_0900_ai_ci
--
-- Execution order matters because of foreign key dependencies:
--   1. users          (no dependencies)
--   2. categories     (depends on users)
--   3. transactions   (depends on users, categories)
--   4. budgets        (depends on users, categories)
--
-- Cross-table triggers and incremental integrity rules are maintained in
-- database/integrity.sql (applied via: npm run db:integrity).
--
-- DO NOT use DROP TABLE or DROP DATABASE in this file.
-- DO NOT insert seed data in this file — that belongs to Phase 1.5.
-- =============================================================================

USE spendtrack_db;

-- =============================================================================
-- TABLE 1: users
--
-- Stores registered SpendTrack user accounts.
--
-- Design notes:
--   - password_hash stores a bcrypt/argon2 hash, never plaintext passwords.
--   - email is marked UNIQUE to prevent duplicate accounts.
--   - The email column uses the database collation (utf8mb4_0900_ai_ci) which
--     is case-insensitive by default, so 'User@Email.com' and 'user@email.com'
--     will be treated as the same address.
--   - updated_at uses ON UPDATE CURRENT_TIMESTAMP so MySQL automatically
--     refreshes it whenever any column in the row is changed.
-- =============================================================================

CREATE TABLE IF NOT EXISTS users (
  user_id       INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  name          VARCHAR(100)  NOT NULL,
  email         VARCHAR(255)  NOT NULL,
  password_hash VARCHAR(255)  NOT NULL,
  created_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP
                              ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (user_id),
  UNIQUE  KEY uq_users_email (email)
)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_0900_ai_ci
COMMENT = 'Registered SpendTrack users';


-- =============================================================================
-- TABLE 2: categories
--
-- Stores predefined (global) and custom (user-owned) income/expense categories.
--
-- Ownership model:
--   Predefined:  user_id = NULL,  is_default = TRUE
--   Custom:      user_id = <id>,  is_default = FALSE
--
-- Uniqueness challenge — MySQL NULL behaviour:
--   In a UNIQUE index, MySQL treats NULL as "unknown", so two NULL values are
--   NOT considered equal. This means a plain UNIQUE(category_name, category_type,
--   user_id) would allow duplicate predefined categories because:
--     ('Food', 'EXPENSE', NULL) vs ('Food', 'EXPENSE', NULL) → both pass!
--
-- Solution — generated discriminator column:
--   We add a virtual column `user_scope` that returns:
--     - user_id  for custom categories  (e.g. 42)
--     - 0        for predefined categories (NULL → 0)
--   The UNIQUE key is then on (category_name, category_type, user_scope),
--   which correctly prevents:
--     a) duplicate predefined categories:   ('Food','EXPENSE', 0) conflicts
--     b) duplicate custom categories per user: ('Gym','EXPENSE', 42) conflicts
--     c) allows the same name across users:  ('Gym','EXPENSE', 42) ≠ ('Gym','EXPENSE', 99)
--
-- Foreign key on user_id:
--   ON DELETE SET NULL  — deleting a user orphans their categories safely;
--     the categories remain visible for historical transaction data until
--     a cleanup job (Phase 1.4) handles them. The alternative (CASCADE)
--     would destroy category rows that transactions still reference.
--   ON UPDATE CASCADE   — if a user_id ever changes, propagate it.
-- =============================================================================

CREATE TABLE IF NOT EXISTS categories (
  category_id   INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  category_name VARCHAR(100)  NOT NULL,
  category_type ENUM('INCOME','EXPENSE') NOT NULL,
  user_id       INT UNSIGNED  NULL     DEFAULT NULL,
  is_default    BOOLEAN       NOT NULL DEFAULT FALSE,

  -- Virtual discriminator: maps NULL → 0 for use in the unique constraint.
  -- STORED = FALSE means it is computed on-the-fly and never written to disk.
  user_scope    INT UNSIGNED  AS (IFNULL(user_id, 0)) VIRTUAL,

  created_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (category_id),

  -- Prevents duplicate category names within the same type and owner scope.
  -- Works correctly for both predefined (scope=0) and custom (scope=user_id) rows.
  UNIQUE KEY uq_categories_name_type_scope (category_name, category_type, user_scope),

  -- Foreign key to users — set NULL when user is deleted (see note above).
  CONSTRAINT fk_categories_user
    FOREIGN KEY (user_id)
    REFERENCES users (user_id)
    ON DELETE SET NULL
    ON UPDATE CASCADE
)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_0900_ai_ci
COMMENT = 'Global predefined and user-defined income/expense categories';


-- =============================================================================
-- TABLE 3: transactions
--
-- Stores every income and expense transaction recorded by a user.
--
-- Design notes:
--   - DECIMAL(12,2) holds amounts up to 9,999,999,999.99 — sufficient for
--     any personal finance use case without floating-point rounding errors.
--   - FLOAT/DOUBLE are intentionally avoided for money (they cannot represent
--     many decimal values exactly, e.g. 0.1 + 0.2 ≠ 0.3 in IEEE 754).
--   - transaction_date (DATE) records when the user says the transaction
--     happened; created_at (TIMESTAMP) records when it was entered into the app.
--     These are often different — e.g. entering a past receipt.
--   - description is nullable; not every transaction needs a note.
--   - category names are NOT stored here — always join to categories.
--     Storing them here would cause data duplication and drift.
--
-- Foreign key deletion policy:
--   user_id:     ON DELETE RESTRICT — prevents deleting a user who still has
--     transactions. The application layer must archive/reassign first.
--   category_id: ON DELETE RESTRICT — prevents deleting a category that is
--     still referenced by transactions. Categories are soft-deleted in the app.
--
-- Positive amount constraint:
--   CHECK (amount > 0) ensures zero or negative monetary values are rejected
--   at the database level, regardless of application logic.
--
-- Indexes:
--   idx_txn_user_date — composite index (user_id, transaction_date DESC).
--     The most common query is "get transactions for user X between two dates".
--     Putting user_id first (high cardinality filter) and date second
--     (range scan) lets MySQL satisfy this query with a single index scan.
--   idx_txn_category   — supports JOIN and GROUP BY on category_id for
--     category-wise spending reports.
-- =============================================================================

CREATE TABLE IF NOT EXISTS transactions (
  transaction_id   BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  user_id          INT UNSIGNED      NOT NULL,
  category_id      INT UNSIGNED      NOT NULL,
  transaction_type ENUM('INCOME','EXPENSE') NOT NULL,
  amount           DECIMAL(12,2)     NOT NULL,
  description      VARCHAR(255)      NULL     DEFAULT NULL,
  transaction_date DATE              NOT NULL,
  created_at       TIMESTAMP         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP         NOT NULL DEFAULT CURRENT_TIMESTAMP
                                     ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (transaction_id),

  -- Composite index: best for "user's transactions in a date range" queries
  INDEX idx_txn_user_date     (user_id, transaction_date DESC),

  -- Index: supports category-wise analysis and JOIN to categories
  INDEX idx_txn_category      (category_id),

  -- Positive amount: enforced at the database level
  CONSTRAINT chk_txn_amount_positive
    CHECK (amount > 0),

  -- Every transaction must belong to an existing user.
  -- RESTRICT: cannot delete a user while they have transactions.
  CONSTRAINT fk_txn_user
    FOREIGN KEY (user_id)
    REFERENCES users (user_id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE,

  -- Every transaction must reference an existing category.
  -- RESTRICT: cannot delete a category while transactions reference it.
  CONSTRAINT fk_txn_category
    FOREIGN KEY (category_id)
    REFERENCES categories (category_id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE
)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_0900_ai_ci
COMMENT = 'All income and expense transactions per user';


-- =============================================================================
-- TABLE 4: budgets
--
-- Stores monthly spending limits set by users for specific expense categories.
--
-- Design notes:
--   - budget_month stores the FIRST DAY of the month (e.g. 2026-11-01).
--     This makes range queries simple: WHERE budget_month = '2026-11-01'.
--     Storing just year+month as separate INT columns is an alternative
--     but requires more complex JOIN conditions.
--   - Only EXPENSE categories should have budgets. This is enforced at the
--     application layer in Phase 1.4 (a CHECK across tables requires a
--     trigger in MySQL, which is deferred to keep this schema simple).
--   - amount > 0 is enforced at the database level.
--
-- Uniqueness:
--   UNIQUE(user_id, category_id, budget_month) prevents a user from setting
--   two different budget limits for the same category in the same month.
--   The application should use INSERT ... ON DUPLICATE KEY UPDATE to allow
--   the user to revise their budget for a month.
--
-- Foreign key deletion policy:
--   user_id:     ON DELETE CASCADE  — removing a user deletes all their budgets.
--     Budgets are user-personal data with no historical significance once the
--     user is gone. This is intentionally different from transactions.
--   category_id: ON DELETE RESTRICT — prevents removing a category that still
--     has an active budget. The user should delete the budget first.
-- =============================================================================

CREATE TABLE IF NOT EXISTS budgets (
  budget_id    INT UNSIGNED   NOT NULL AUTO_INCREMENT,
  user_id      INT UNSIGNED   NOT NULL,
  category_id  INT UNSIGNED   NOT NULL,
  amount       DECIMAL(12,2)  NOT NULL,
  budget_month DATE           NOT NULL,
  created_at   TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP
                              ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (budget_id),

  -- One budget per user per category per month
  UNIQUE KEY uq_budget_user_cat_month (user_id, category_id, budget_month),

  -- Positive amount constraint
  CONSTRAINT chk_budget_amount_positive
    CHECK (amount > 0),

  -- Budget month must always be the first day of a month (YYYY-MM-01)
  CONSTRAINT chk_budgets_month_first_day
    CHECK (DAY(budget_month) = 1),

  -- Deleting a user removes all their budgets (personal data, no FK dependants)
  CONSTRAINT fk_budget_user
    FOREIGN KEY (user_id)
    REFERENCES users (user_id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  -- Deleting a category is blocked while budgets reference it
  CONSTRAINT fk_budget_category
    FOREIGN KEY (category_id)
    REFERENCES categories (category_id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE
)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_0900_ai_ci
COMMENT = 'Monthly spending budgets per user and category';

