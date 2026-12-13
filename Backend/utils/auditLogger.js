const { query } = require('../config/db');

// Writes one row to audit_logs. Never throws: a logging problem must not break the request.
async function logAction({ userId = null, branchId = null, action, tableName = null, recordId = null, details = null, ipAddress = null }) {
  try {
    await query(
      `INSERT INTO audit_logs (user_id, branch_id, action, table_name, record_id, details, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [userId, branchId, action, tableName, recordId, details ? String(details).slice(0, 500) : null, ipAddress]
    );
  } catch (err) {
    console.error('Failed to write audit log:', err.message);
  }
}

module.exports = { logAction };
