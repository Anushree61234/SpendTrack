-- =============================================================================
-- SpendTrack — Database Integrity Rules
-- Phase 1.4: Triggers, CHECK Constraints & Audit
--
-- MySQL 8.0.44 | Applies AFTER schema.sql has been run.
--
-- This file is the canonical SQL reference (compatible with MySQL Workbench /
-- mysql CLI using DELIMITER $$). For programmatic execution from Node.js,
-- run: npm run db:integrity (backend/scripts/runIntegrity.js), which applies
-- the exact same constraints and triggers idempotently.
--
-- DO NOT use DROP TABLE, DROP DATABASE, or TRUNCATE in this file.
-- =============================================================================

USE spendtrack_db;


-- =============================================================================
-- SECTION 1: CHECK CONSTRAINTS (via ALTER TABLE)
--
-- Note on categories.is_default / categories.user_id:
--   MySQL 8.0 does NOT allow a CHECK constraint on a column that participates
--   in a foreign-key referential action (fk_categories_user uses ON DELETE SET NULL
--   on user_id). Therefore, is_default/user_id consistency is enforced via
--   BEFORE INSERT and BEFORE UPDATE triggers on `categories` (see Section 2).
-- =============================================================================

-- ── 1A. budgets: budget_month must be the first day of a month ───────────────
--
-- Rule: budget_month = YYYY-MM-01 always.
--   DAY('2026-11-01') = 1  → valid
--   DAY('2026-11-15') = 15 → rejected

ALTER TABLE budgets
  ADD CONSTRAINT chk_budgets_month_first_day
    CHECK (DAY(budget_month) = 1);


-- =============================================================================
-- SECTION 2: TRIGGERS
--
-- MySQL CHECK constraints cannot span multiple tables, so cross-table
-- integrity rules are enforced with BEFORE INSERT / BEFORE UPDATE / BEFORE DELETE
-- triggers raising SQLSTATE '45000'.
-- =============================================================================

DELIMITER $$

-- ── 2A. categories: is_default and user_id consistency (INSERT) ──────────────
--
-- Rule:
--   is_default = TRUE  → user_id MUST be NULL     (global predefined)
--   is_default = FALSE → user_id MUST be NOT NULL (custom user-owned)

DROP TRIGGER IF EXISTS trg_categories_consistency_insert$$

CREATE TRIGGER trg_categories_consistency_insert
  BEFORE INSERT ON categories
  FOR EACH ROW
BEGIN
  IF (NEW.is_default = TRUE AND NEW.user_id IS NOT NULL) OR
     (NEW.is_default = FALSE AND NEW.user_id IS NULL) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Default categories must have user_id NULL; custom categories must have a non-NULL user_id';
  END IF;
END$$


-- ── 2B. categories: is_default, user_id, and category_type protection (UPDATE) ─
--
-- 1. Enforces is_default / user_id consistency on explicit UPDATEs.
--    (FK ON DELETE SET NULL does not fire BEFORE UPDATE triggers, so user
--     deletion can still orphan a custom category safely as is_default=FALSE,
--     user_id=NULL.)
-- 2. Prevents changing category_type if existing transactions or budgets would
--    become inconsistent.

DROP TRIGGER IF EXISTS trg_categories_consistency_update$$

CREATE TRIGGER trg_categories_consistency_update
  BEFORE UPDATE ON categories
  FOR EACH ROW
BEGIN
  DECLARE v_txn_count INT DEFAULT 0;
  DECLARE v_bgt_count INT DEFAULT 0;

  IF (NEW.is_default = TRUE AND NEW.user_id IS NOT NULL) OR
     (NEW.is_default = FALSE AND NEW.user_id IS NULL) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Default categories must have user_id NULL; custom categories must have a non-NULL user_id';
  END IF;

  IF NEW.category_type != OLD.category_type THEN
    SELECT COUNT(*) INTO v_txn_count
      FROM transactions
     WHERE category_id = OLD.category_id;

    IF v_txn_count > 0 THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Cannot change category_type while transactions reference this category';
    END IF;

    IF NEW.category_type != 'EXPENSE' THEN
      SELECT COUNT(*) INTO v_bgt_count
        FROM budgets
       WHERE category_id = OLD.category_id;

      IF v_bgt_count > 0 THEN
        SIGNAL SQLSTATE '45000'
          SET MESSAGE_TEXT = 'Cannot change category_type from EXPENSE while budgets reference this category';
      END IF;
    END IF;
  END IF;
END$$


-- ── 2C. Transaction type must match category type (INSERT) ───────────────────

DROP TRIGGER IF EXISTS trg_transactions_type_check_insert$$

CREATE TRIGGER trg_transactions_type_check_insert
  BEFORE INSERT ON transactions
  FOR EACH ROW
BEGIN
  DECLARE v_cat_type ENUM('INCOME','EXPENSE');

  SELECT category_type INTO v_cat_type
    FROM categories
   WHERE category_id = NEW.category_id;

  IF v_cat_type != NEW.transaction_type THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Transaction type must match the category type (INCOME or EXPENSE)';
  END IF;
END$$


-- ── 2D. Transaction type must match category type (UPDATE) ───────────────────

DROP TRIGGER IF EXISTS trg_transactions_type_check_update$$

CREATE TRIGGER trg_transactions_type_check_update
  BEFORE UPDATE ON transactions
  FOR EACH ROW
BEGIN
  DECLARE v_cat_type ENUM('INCOME','EXPENSE');

  IF NEW.transaction_type != OLD.transaction_type OR NEW.category_id != OLD.category_id THEN
    SELECT category_type INTO v_cat_type
      FROM categories
     WHERE category_id = NEW.category_id;

    IF v_cat_type != NEW.transaction_type THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Transaction type must match the category type (INCOME or EXPENSE)';
    END IF;
  END IF;
END$$


-- ── 2E. Category ownership & isolation for transactions (INSERT) ─────────────
--
-- A category is usable in a transaction ONLY if:
--   1. It is a genuine predefined category (is_default = TRUE AND user_id IS NULL), OR
--   2. It is the transaction owner's custom category (is_default = FALSE AND user_id = NEW.user_id).
--
-- Orphaned custom categories (is_default = FALSE AND user_id IS NULL) are
-- explicitly rejected so they can never become globally accessible.

DROP TRIGGER IF EXISTS trg_transactions_category_ownership_insert$$

CREATE TRIGGER trg_transactions_category_ownership_insert
  BEFORE INSERT ON transactions
  FOR EACH ROW
BEGIN
  DECLARE v_cat_user_id INT UNSIGNED;
  DECLARE v_is_default  BOOLEAN;

  SELECT user_id, is_default INTO v_cat_user_id, v_is_default
    FROM categories
   WHERE category_id = NEW.category_id;

  IF NOT (
    (v_is_default = TRUE  AND v_cat_user_id IS NULL) OR
    (v_is_default = FALSE AND v_cat_user_id IS NOT NULL AND v_cat_user_id = NEW.user_id)
  ) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Users may only use their own custom categories or genuine global predefined categories in transactions';
  END IF;
END$$


-- ── 2F. Category ownership & isolation for transactions (UPDATE) ─────────────

DROP TRIGGER IF EXISTS trg_transactions_category_ownership_update$$

CREATE TRIGGER trg_transactions_category_ownership_update
  BEFORE UPDATE ON transactions
  FOR EACH ROW
BEGIN
  DECLARE v_cat_user_id INT UNSIGNED;
  DECLARE v_is_default  BOOLEAN;

  IF NEW.category_id != OLD.category_id OR NEW.user_id != OLD.user_id THEN
    SELECT user_id, is_default INTO v_cat_user_id, v_is_default
      FROM categories
     WHERE category_id = NEW.category_id;

    IF NOT (
      (v_is_default = TRUE  AND v_cat_user_id IS NULL) OR
      (v_is_default = FALSE AND v_cat_user_id IS NOT NULL AND v_cat_user_id = NEW.user_id)
    ) THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Users may only use their own custom categories or genuine global predefined categories in transactions';
    END IF;
  END IF;
END$$


-- ── 2G. Budgets must only use EXPENSE categories (INSERT) ────────────────────

DROP TRIGGER IF EXISTS trg_budgets_expense_only_insert$$

CREATE TRIGGER trg_budgets_expense_only_insert
  BEFORE INSERT ON budgets
  FOR EACH ROW
BEGIN
  DECLARE v_cat_type ENUM('INCOME','EXPENSE');

  SELECT category_type INTO v_cat_type
    FROM categories
   WHERE category_id = NEW.category_id;

  IF v_cat_type != 'EXPENSE' THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Budgets can only be created for EXPENSE categories';
  END IF;
END$$


-- ── 2H. Budgets must only use EXPENSE categories (UPDATE) ────────────────────

DROP TRIGGER IF EXISTS trg_budgets_expense_only_update$$

CREATE TRIGGER trg_budgets_expense_only_update
  BEFORE UPDATE ON budgets
  FOR EACH ROW
BEGIN
  DECLARE v_cat_type ENUM('INCOME','EXPENSE');

  IF NEW.category_id != OLD.category_id THEN
    SELECT category_type INTO v_cat_type
      FROM categories
     WHERE category_id = NEW.category_id;

    IF v_cat_type != 'EXPENSE' THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Budgets can only be created for EXPENSE categories';
    END IF;
  END IF;
END$$


-- ── 2I. Category ownership & isolation for budgets (INSERT) ──────────────────

DROP TRIGGER IF EXISTS trg_budgets_category_ownership_insert$$

CREATE TRIGGER trg_budgets_category_ownership_insert
  BEFORE INSERT ON budgets
  FOR EACH ROW
BEGIN
  DECLARE v_cat_user_id INT UNSIGNED;
  DECLARE v_is_default  BOOLEAN;

  SELECT user_id, is_default INTO v_cat_user_id, v_is_default
    FROM categories
   WHERE category_id = NEW.category_id;

  IF NOT (
    (v_is_default = TRUE  AND v_cat_user_id IS NULL) OR
    (v_is_default = FALSE AND v_cat_user_id IS NOT NULL AND v_cat_user_id = NEW.user_id)
  ) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Users may only budget using their own custom categories or genuine global predefined categories';
  END IF;
END$$


-- ── 2J. Category ownership & isolation for budgets (UPDATE) ──────────────────

DROP TRIGGER IF EXISTS trg_budgets_category_ownership_update$$

CREATE TRIGGER trg_budgets_category_ownership_update
  BEFORE UPDATE ON budgets
  FOR EACH ROW
BEGIN
  DECLARE v_cat_user_id INT UNSIGNED;
  DECLARE v_is_default  BOOLEAN;

  IF NEW.category_id != OLD.category_id OR NEW.user_id != OLD.user_id THEN
    SELECT user_id, is_default INTO v_cat_user_id, v_is_default
      FROM categories
     WHERE category_id = NEW.category_id;

    IF NOT (
      (v_is_default = TRUE  AND v_cat_user_id IS NULL) OR
      (v_is_default = FALSE AND v_cat_user_id IS NOT NULL AND v_cat_user_id = NEW.user_id)
    ) THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Users may only budget using their own custom categories or genuine global predefined categories';
    END IF;
  END IF;
END$$


-- ── 2K. Protect custom categories on user deletion ───────────────────────────
--
-- Marks custom categories with a unique [orphaned-<user_id>] prefix before
-- fk_categories_user (ON DELETE SET NULL) sets user_id = NULL.
-- Including OLD.user_id in the prefix prevents uq_categories_name_type_scope
-- collisions if two deleted users both had a custom category with the same name.

DROP TRIGGER IF EXISTS trg_users_protect_custom_categories$$

CREATE TRIGGER trg_users_protect_custom_categories
  BEFORE DELETE ON users
  FOR EACH ROW
BEGIN
  UPDATE categories
     SET category_name = CONCAT('[orphaned-', OLD.user_id, '] ', LEFT(category_name, 80))
   WHERE user_id = OLD.user_id
     AND is_default = FALSE;
END$$

DELIMITER ;
