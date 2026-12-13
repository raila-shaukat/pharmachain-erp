const fs = require('fs');
const path = require('path');
const { query, getConnection } = require('../config/db');

// Order matters for restore (parents before children).
const TABLES = [
  'branches', 'users', 'medicines', 'suppliers', 'customers', 'stock',
  'purchase_orders', 'purchase_order_items', 'sales', 'sale_items', 'sale_item_allocations',
  'stock_transfers', 'finance_records', 'custom_modules', 'custom_module_records',
  'audit_logs', 'backups',
];
// Tables that may be missing from older backups (e.g. made before these features existed).
const OPTIONAL = new Set(['sale_item_allocations', 'custom_modules', 'custom_module_records']);
// The audit trail is never wiped by a restore - missing rows are added, existing rows are kept.
const KEEP_EXISTING = new Set(['audit_logs', 'backups']);

const DATETIME_COLS = new Set(['order_date', 'sale_date', 'transfer_date', 'record_date', 'log_timestamp',
  'backup_date', 'locked_until', 'created_at', 'updated_at']);

// Stored OUTSIDE the project/live-DB path on purpose (requirement 2.4:
// backups must survive an attack that wipes the live database).
const BACKUP_ROOT = process.env.BACKUP_DIR
  ? path.resolve(__dirname, '..', process.env.BACKUP_DIR)
  : path.join(__dirname, '..', '..', 'pharmacy_backups');

async function performBackup(performedByUserId) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDir = path.join(BACKUP_ROOT, timestamp);
  fs.mkdirSync(backupDir, { recursive: true });
  try {
    for (const table of TABLES) {
      const rows = await query(`SELECT * FROM \`${table}\``);
      fs.writeFileSync(path.join(backupDir, `${table}.json`), JSON.stringify(rows, null, 2));
    }
    await query(
      `INSERT INTO backups (performed_by, file_location, status) VALUES (?, ?, 'SUCCESS')`,
      [performedByUserId || null, backupDir]
    );
    return { success: true, location: backupDir };
  } catch (err) {
    try {
      await query(`INSERT INTO backups (performed_by, file_location, status) VALUES (?, ?, 'FAILED')`, [performedByUserId || null, backupDir]);
    } catch (e) {
      console.error('Failed to log failed backup:', e.message);
    }
    throw err;
  }
}

// Convert a JSON value from a backup file into something safe to bind into MySQL.
// Also accepts backups made by the old Oracle version (UPPER_CASE column names).
function prepareRow(sourceRow) {
  const row = {};
  for (const [rawKey, rawVal] of Object.entries(sourceRow)) {
    const key = rawKey.toLowerCase();
    let val = rawVal;
    if (typeof val === 'string' && DATETIME_COLS.has(key) && !Number.isNaN(Date.parse(val))) {
      val = new Date(val);
    } else if (key === 'expiry_date' && typeof val === 'string') {
      val = val.slice(0, 10);
    } else if (val !== null && typeof val === 'object') {
      val = JSON.stringify(val); // JSON columns (fields / data)
    }
    row[key] = val;
  }
  return row;
}

function readBackupTable(dir, table) {
  const filePath = path.join(dir, `${table}.json`);
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    if (OPTIONAL.has(table)) return [];
    throw new Error(`Backup is incomplete: missing ${table}.json`);
  }
  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (!Array.isArray(parsed) || parsed.some((row) =>
    !row || typeof row !== 'object' || Array.isArray(row) ||
    Object.keys(row).some((column) => !/^[A-Za-z][A-Za-z0-9_]*$/.test(column))
  )) throw new Error(`Invalid backup data for ${table}`);
  return parsed;
}

async function restoreBackup(backupDir) {
  const resolved = path.resolve(backupDir);
  const root = path.resolve(BACKUP_ROOT);
  if (!resolved.startsWith(root + path.sep)) throw new Error('Invalid backup location');
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) throw new Error('Backup does not exist');

  // Validate the complete backup BEFORE deleting any live records.
  const data = {};
  for (const table of TABLES) data[table] = readBackupTable(resolved, table).map(prepareRow);

  const conn = await getConnection();
  try {
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    await conn.beginTransaction();
    for (const table of [...TABLES].reverse()) {
      if (KEEP_EXISTING.has(table)) continue;
      if (OPTIONAL.has(table) && !fs.existsSync(path.join(resolved, `${table}.json`))) continue;
      await conn.query(`DELETE FROM \`${table}\``);
    }
    for (const table of TABLES) {
      for (const row of data[table]) {
        const columns = Object.keys(row);
        if (!columns.length) continue;
        const verb = KEEP_EXISTING.has(table) ? 'INSERT IGNORE' : 'INSERT';
        await conn.query(
          `${verb} INTO \`${table}\` (${columns.map((c) => `\`${c}\``).join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
          columns.map((c) => row[c])
        );
      }
    }
    await conn.commit();
    return { success: true };
  } catch (err) {
    try { await conn.rollback(); } catch (_) { /* ignore */ }
    throw err;
  } finally {
    try { await conn.query('SET FOREIGN_KEY_CHECKS = 1'); } catch (_) { /* ignore */ }
    conn.release();
  }
}

function listBackups() {
  if (!fs.existsSync(BACKUP_ROOT)) return [];
  return fs.readdirSync(BACKUP_ROOT).filter((n) => /^[0-9T-Z-]+$/.test(n)).sort().reverse();
}

module.exports = { performBackup, restoreBackup, listBackups, BACKUP_ROOT };
