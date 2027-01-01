/**
 * SpendTrack — Integrity Migration Runner (Phase 1.4)
 *
 * Applies all Phase 1.4 integrity rules to spendtrack_db.
 * Kept 100% consistent with database/integrity.sql.
 *
 * Idempotency:
 *   - CHECK constraints are checked against information_schema.TABLE_CONSTRAINTS
 *     before running ALTER TABLE (no blind error suppression).
 *   - Triggers use DROP TRIGGER IF EXISTS before CREATE TRIGGER.
 *
 * Run from backend/: npm run db:integrity
 */

import mysql from 'mysql2/promise'
import dotenv from 'dotenv'

dotenv.config()

const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME } = process.env

const checkConstraints = [
  {
    table: 'budgets',
    name:  'chk_budgets_month_first_day',
    sql:   `ALTER TABLE budgets
              ADD CONSTRAINT chk_budgets_month_first_day
                CHECK (DAY(budget_month) = 1)`,
  },
]

const triggers = [
  // ── categories consistency & type-change protection ────────────────────────
  ['trg_categories_consistency_insert',
  `CREATE TRIGGER trg_categories_consistency_insert
   BEFORE INSERT ON categories
   FOR EACH ROW
   BEGIN
     IF (NEW.is_default = TRUE AND NEW.user_id IS NOT NULL) OR
        (NEW.is_default = FALSE AND NEW.user_id IS NULL) THEN
       SIGNAL SQLSTATE '45000'
         SET MESSAGE_TEXT = 'Default categories must have user_id NULL; custom categories must have a non-NULL user_id';
     END IF;
   END`],

  ['trg_categories_consistency_update',
  `CREATE TRIGGER trg_categories_consistency_update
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
   END`],

  // ── transactions type & ownership checks ───────────────────────────────────
  ['trg_transactions_type_check_insert',
  `CREATE TRIGGER trg_transactions_type_check_insert
   BEFORE INSERT ON transactions
   FOR EACH ROW
   BEGIN
     DECLARE v_cat_type ENUM('INCOME','EXPENSE');
     SELECT category_type INTO v_cat_type
       FROM categories WHERE category_id = NEW.category_id;
     IF v_cat_type != NEW.transaction_type THEN
       SIGNAL SQLSTATE '45000'
         SET MESSAGE_TEXT = 'Transaction type must match the category type (INCOME or EXPENSE)';
     END IF;
   END`],

  ['trg_transactions_type_check_update',
  `CREATE TRIGGER trg_transactions_type_check_update
   BEFORE UPDATE ON transactions
   FOR EACH ROW
   BEGIN
     DECLARE v_cat_type ENUM('INCOME','EXPENSE');
     IF NEW.transaction_type != OLD.transaction_type OR NEW.category_id != OLD.category_id THEN
       SELECT category_type INTO v_cat_type
         FROM categories WHERE category_id = NEW.category_id;
       IF v_cat_type != NEW.transaction_type THEN
         SIGNAL SQLSTATE '45000'
           SET MESSAGE_TEXT = 'Transaction type must match the category type (INCOME or EXPENSE)';
       END IF;
     END IF;
   END`],

  ['trg_transactions_category_ownership_insert',
  `CREATE TRIGGER trg_transactions_category_ownership_insert
   BEFORE INSERT ON transactions
   FOR EACH ROW
   BEGIN
     DECLARE v_cat_user_id INT UNSIGNED;
     DECLARE v_is_default  BOOLEAN;
     SELECT user_id, is_default INTO v_cat_user_id, v_is_default
       FROM categories WHERE category_id = NEW.category_id;
     IF NOT (
       (v_is_default = TRUE  AND v_cat_user_id IS NULL) OR
       (v_is_default = FALSE AND v_cat_user_id IS NOT NULL AND v_cat_user_id = NEW.user_id)
     ) THEN
       SIGNAL SQLSTATE '45000'
         SET MESSAGE_TEXT = 'Users may only use their own custom categories or genuine global predefined categories in transactions';
     END IF;
   END`],

  ['trg_transactions_category_ownership_update',
  `CREATE TRIGGER trg_transactions_category_ownership_update
   BEFORE UPDATE ON transactions
   FOR EACH ROW
   BEGIN
     DECLARE v_cat_user_id INT UNSIGNED;
     DECLARE v_is_default  BOOLEAN;
     IF NEW.category_id != OLD.category_id OR NEW.user_id != OLD.user_id THEN
       SELECT user_id, is_default INTO v_cat_user_id, v_is_default
         FROM categories WHERE category_id = NEW.category_id;
       IF NOT (
         (v_is_default = TRUE  AND v_cat_user_id IS NULL) OR
         (v_is_default = FALSE AND v_cat_user_id IS NOT NULL AND v_cat_user_id = NEW.user_id)
       ) THEN
         SIGNAL SQLSTATE '45000'
           SET MESSAGE_TEXT = 'Users may only use their own custom categories or genuine global predefined categories in transactions';
       END IF;
     END IF;
   END`],

  // ── budgets type & ownership checks ────────────────────────────────────────
  ['trg_budgets_expense_only_insert',
  `CREATE TRIGGER trg_budgets_expense_only_insert
   BEFORE INSERT ON budgets
   FOR EACH ROW
   BEGIN
     DECLARE v_cat_type ENUM('INCOME','EXPENSE');
     SELECT category_type INTO v_cat_type
       FROM categories WHERE category_id = NEW.category_id;
     IF v_cat_type != 'EXPENSE' THEN
       SIGNAL SQLSTATE '45000'
         SET MESSAGE_TEXT = 'Budgets can only be created for EXPENSE categories';
     END IF;
   END`],

  ['trg_budgets_expense_only_update',
  `CREATE TRIGGER trg_budgets_expense_only_update
   BEFORE UPDATE ON budgets
   FOR EACH ROW
   BEGIN
     DECLARE v_cat_type ENUM('INCOME','EXPENSE');
     IF NEW.category_id != OLD.category_id THEN
       SELECT category_type INTO v_cat_type
         FROM categories WHERE category_id = NEW.category_id;
       IF v_cat_type != 'EXPENSE' THEN
         SIGNAL SQLSTATE '45000'
           SET MESSAGE_TEXT = 'Budgets can only be created for EXPENSE categories';
       END IF;
     END IF;
   END`],

  ['trg_budgets_category_ownership_insert',
  `CREATE TRIGGER trg_budgets_category_ownership_insert
   BEFORE INSERT ON budgets
   FOR EACH ROW
   BEGIN
     DECLARE v_cat_user_id INT UNSIGNED;
     DECLARE v_is_default  BOOLEAN;
     SELECT user_id, is_default INTO v_cat_user_id, v_is_default
       FROM categories WHERE category_id = NEW.category_id;
     IF NOT (
       (v_is_default = TRUE  AND v_cat_user_id IS NULL) OR
       (v_is_default = FALSE AND v_cat_user_id IS NOT NULL AND v_cat_user_id = NEW.user_id)
     ) THEN
       SIGNAL SQLSTATE '45000'
         SET MESSAGE_TEXT = 'Users may only budget using their own custom categories or genuine global predefined categories';
     END IF;
   END`],

  ['trg_budgets_category_ownership_update',
  `CREATE TRIGGER trg_budgets_category_ownership_update
   BEFORE UPDATE ON budgets
   FOR EACH ROW
   BEGIN
     DECLARE v_cat_user_id INT UNSIGNED;
     DECLARE v_is_default  BOOLEAN;
     IF NEW.category_id != OLD.category_id OR NEW.user_id != OLD.user_id THEN
       SELECT user_id, is_default INTO v_cat_user_id, v_is_default
         FROM categories WHERE category_id = NEW.category_id;
       IF NOT (
         (v_is_default = TRUE  AND v_cat_user_id IS NULL) OR
         (v_is_default = FALSE AND v_cat_user_id IS NOT NULL AND v_cat_user_id = NEW.user_id)
       ) THEN
         SIGNAL SQLSTATE '45000'
           SET MESSAGE_TEXT = 'Users may only budget using their own custom categories or genuine global predefined categories';
       END IF;
     END IF;
   END`],

  // ── users deletion protection ──────────────────────────────────────────────
  ['trg_users_protect_custom_categories',
  `CREATE TRIGGER trg_users_protect_custom_categories
   BEFORE DELETE ON users
   FOR EACH ROW
   BEGIN
     UPDATE categories
        SET category_name = CONCAT('[orphaned-', OLD.user_id, '] ', LEFT(category_name, 80))
      WHERE user_id = OLD.user_id
        AND is_default = FALSE;
   END`],
]

async function runIntegrity() {
  const connection = await mysql.createConnection({
    host: DB_HOST,
    port: Number(DB_PORT),
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_NAME,
  })

  console.log(`\n  Applying Phase 1.4 integrity rules to ${DB_NAME}...\n`)

  let applied = 0
  let skipped = 0

  try {
    // 1. CHECK constraints (query information_schema first; never suppress errors)
    for (const chk of checkConstraints) {
      const [existing] = await connection.execute(
        `SELECT CONSTRAINT_NAME
           FROM information_schema.TABLE_CONSTRAINTS
          WHERE CONSTRAINT_SCHEMA = ?
            AND TABLE_NAME = ?
            AND CONSTRAINT_NAME = ?
            AND CONSTRAINT_TYPE = 'CHECK'`,
        [DB_NAME, chk.table, chk.name]
      )

      if (existing.length > 0) {
        console.log(`  ⊘  (already exists, skipped) CHECK ${chk.table}.${chk.name}`)
        skipped++
      } else {
        await connection.query(chk.sql)
        console.log(`  ✓  ADD CHECK ${chk.table}.${chk.name}`)
        applied++
      }
    }

    // 2. Triggers (DROP IF EXISTS + CREATE TRIGGER)
    for (const [name, createSql] of triggers) {
      await connection.query(`DROP TRIGGER IF EXISTS \`${name}\``)
      await connection.query(createSql)
      console.log(`  ✓  CREATE TRIGGER ${name}`)
      applied++
    }

    // 3. Final verification
    const [activeTriggers] = await connection.query(
      `SELECT TRIGGER_NAME, EVENT_MANIPULATION, EVENT_OBJECT_TABLE
         FROM information_schema.TRIGGERS
        WHERE TRIGGER_SCHEMA = ?
        ORDER BY EVENT_OBJECT_TABLE, TRIGGER_NAME`,
      [DB_NAME]
    )

    console.log(`\n  Triggers now active (${activeTriggers.length}):`)
    activeTriggers.forEach(t =>
      console.log(`    • ${t.TRIGGER_NAME} (${t.EVENT_MANIPULATION} ON ${t.EVENT_OBJECT_TABLE})`)
    )

    console.log(`\n  Applied: ${applied}  |  Skipped: ${skipped}`)
    console.log('\n  ✅ All integrity rules applied successfully.\n')
  } finally {
    await connection.end()
  }
}

runIntegrity().catch(err => {
  console.error('\n  ✗ Migration failed:', err.message, '\n')
  process.exit(1)
})
