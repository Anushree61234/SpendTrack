import pool from '../config/db.js'

const c = await pool.getConnection()

try {
  console.log('\n=== LIVE DATABASE AUDIT ===\n')

  // Tables & row counts
  const [tbls] = await c.execute('SHOW TABLES')
  const tableNames = tbls.map(t => Object.values(t)[0])
  console.log('Tables & Row Counts:')
  for (const tbl of tableNames) {
    const [[cnt]] = await c.query(`SELECT COUNT(*) AS n FROM \`${tbl}\``)
    console.log(`  ${tbl.padEnd(16)} ${cnt.n} rows`)
  }

  // Existing triggers
  const [trgs] = await c.execute(
    `SELECT TRIGGER_NAME, EVENT_MANIPULATION, EVENT_OBJECT_TABLE, ACTION_TIMING
       FROM information_schema.TRIGGERS
      WHERE TRIGGER_SCHEMA = DATABASE()
      ORDER BY EVENT_OBJECT_TABLE, TRIGGER_NAME`
  )
  console.log(`\nTriggers (${trgs.length}):`)
  if (trgs.length === 0) console.log('  (none)')
  trgs.forEach(t =>
    console.log(`  ${t.TRIGGER_NAME} — ${t.ACTION_TIMING} ${t.EVENT_MANIPULATION} ON ${t.EVENT_OBJECT_TABLE}`)
  )

  // CHECK constraints (join on CONSTRAINT_SCHEMA, not CONSTRAINT_CATALOG)
  const [chks] = await c.execute(
    `SELECT tc.TABLE_NAME, cc.CONSTRAINT_NAME, cc.CHECK_CLAUSE
       FROM information_schema.CHECK_CONSTRAINTS cc
       JOIN information_schema.TABLE_CONSTRAINTS tc
         ON tc.CONSTRAINT_SCHEMA = cc.CONSTRAINT_SCHEMA
        AND tc.CONSTRAINT_NAME   = cc.CONSTRAINT_NAME
      WHERE cc.CONSTRAINT_SCHEMA = DATABASE()
      ORDER BY tc.TABLE_NAME, cc.CONSTRAINT_NAME`
  )
  console.log(`\nCHECK constraints (${chks.length}):`)
  if (chks.length === 0) console.log('  (none)')
  chks.forEach(r => console.log(`  [${r.TABLE_NAME}] ${r.CONSTRAINT_NAME}: ${r.CHECK_CLAUSE}`))

  // Foreign keys
  const [fks] = await c.execute(
    `SELECT kcu.TABLE_NAME, kcu.COLUMN_NAME, kcu.REFERENCED_TABLE_NAME,
            kcu.REFERENCED_COLUMN_NAME, rc.DELETE_RULE, rc.UPDATE_RULE, kcu.CONSTRAINT_NAME
       FROM information_schema.KEY_COLUMN_USAGE kcu
       JOIN information_schema.REFERENTIAL_CONSTRAINTS rc
         ON rc.CONSTRAINT_SCHEMA = kcu.TABLE_SCHEMA AND rc.CONSTRAINT_NAME = kcu.CONSTRAINT_NAME
      WHERE kcu.TABLE_SCHEMA = DATABASE() AND kcu.REFERENCED_TABLE_NAME IS NOT NULL
      ORDER BY kcu.TABLE_NAME, kcu.COLUMN_NAME`
  )
  console.log(`\nForeign Keys (${fks.length}):`)
  fks.forEach(fk =>
    console.log(`  ${fk.TABLE_NAME}.${fk.COLUMN_NAME} → ${fk.REFERENCED_TABLE_NAME}.${fk.REFERENCED_COLUMN_NAME}  DEL:${fk.DELETE_RULE} UPD:${fk.UPDATE_RULE}`)
  )

  // categories — is_default / user_id relationship audit
  const [cats] = await c.execute(
    `SELECT
       COALESCE(SUM(is_default = 1 AND user_id IS NULL), 0)     AS default_global,
       COALESCE(SUM(is_default = 0 AND user_id IS NOT NULL), 0) AS custom_owned,
       COALESCE(SUM(is_default = 1 AND user_id IS NOT NULL), 0) AS bad_default_with_user,
       COALESCE(SUM(is_default = 0 AND user_id IS NULL), 0)     AS orphaned_custom_no_user,
       COUNT(*) AS total
     FROM categories`
  )
  console.log('\nCategories audit:')
  console.log('  ', JSON.stringify(cats[0]))

  console.log('\n=== AUDIT COMPLETE ===\n')
} finally {
  c.release()
  await pool.end()
}
