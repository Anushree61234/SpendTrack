import pool from '../config/db.js'

const c = await pool.getConnection()

// Show indexes per table
console.log('=== INDEXES ===')
for (const tbl of ['users', 'categories', 'transactions', 'budgets']) {
  const [rows] = await c.execute(`SHOW INDEX FROM \`${tbl}\``)
  console.log(`\n${tbl}:`)
  rows.forEach(r =>
    console.log(`  ${r.Key_name.padEnd(42)} col: ${r.Column_name.padEnd(20)} type: ${r.Index_type}`)
  )
}

// Show foreign keys
console.log('\n=== FOREIGN KEYS ===')
const [fks] = await c.execute(`
  SELECT kcu.TABLE_NAME, kcu.CONSTRAINT_NAME, kcu.COLUMN_NAME,
         kcu.REFERENCED_TABLE_NAME, kcu.REFERENCED_COLUMN_NAME,
         rc.DELETE_RULE, rc.UPDATE_RULE
  FROM information_schema.KEY_COLUMN_USAGE kcu
  JOIN information_schema.REFERENTIAL_CONSTRAINTS rc
    ON rc.CONSTRAINT_SCHEMA = kcu.TABLE_SCHEMA
    AND rc.CONSTRAINT_NAME  = kcu.CONSTRAINT_NAME
  WHERE kcu.TABLE_SCHEMA = 'spendtrack_db'
    AND kcu.REFERENCED_TABLE_NAME IS NOT NULL
  ORDER BY kcu.TABLE_NAME, kcu.CONSTRAINT_NAME
`)
fks.forEach(fk =>
  console.log(`  ${(fk.TABLE_NAME + '.' + fk.COLUMN_NAME).padEnd(35)} → ${(fk.REFERENCED_TABLE_NAME + '.' + fk.REFERENCED_COLUMN_NAME).padEnd(25)} DEL:${fk.DELETE_RULE}  UPD:${fk.UPDATE_RULE}`)
)

c.release()
await pool.end()

