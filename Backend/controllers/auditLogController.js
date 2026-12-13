const { query } = require('../config/db');
const { validateDateRange } = require('../utils/dates');
const { sendCSV } = require('../utils/csv');
const { handler, HttpError, toId } = require('../utils/http');

// Builds the WHERE clause from optional filters (all values are bound, never concatenated).
function buildFilter(q) {
  const error = validateDateRange(q.start, q.end);
  if (error) throw new HttpError(400, error);
  const where = [];
  const params = [];
  if (q.start) { where.push('l.log_timestamp >= ?'); params.push(`${q.start} 00:00:00`); }
  if (q.end) { where.push('l.log_timestamp < DATE_ADD(?, INTERVAL 1 DAY)'); params.push(`${q.end} 00:00:00`); }
  if (q.action) { where.push('l.action = ?'); params.push(String(q.action)); }
  if (q.user_id && toId(q.user_id)) { where.push('l.user_id = ?'); params.push(toId(q.user_id)); }
  if (q.branch_id && toId(q.branch_id)) { where.push('l.branch_id = ?'); params.push(toId(q.branch_id)); }
  return { clause: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

const BASE_SQL = `
  SELECT l.id, l.user_id, u.name AS user_name, l.branch_id, b.name AS branch_name, l.action,
         l.table_name, l.record_id, l.details, l.log_timestamp, l.ip_address
  FROM audit_logs l
  LEFT JOIN users u ON u.id = l.user_id
  LEFT JOIN branches b ON b.id = l.branch_id`;

// Read-only by design: no update/delete route exists anywhere for this table (requirement 2.5).
const listLogs = handler(async (req, res) => {
  const { clause, params } = buildFilter(req.query);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 500, 1), 5000);
  const rows = await query(`${BASE_SQL} ${clause} ORDER BY l.log_timestamp DESC, l.id DESC LIMIT ?`, [...params, limit]);
  res.json({ success: true, logs: rows });
});

const exportLogs = handler(async (req, res) => {
  const { clause, params } = buildFilter(req.query);
  const rows = await query(`${BASE_SQL} ${clause} ORDER BY l.log_timestamp DESC, l.id DESC LIMIT 50000`, params);
  sendCSV(res, `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`, [
    { key: 'id', label: 'Log ID' },
    { key: 'log_timestamp', label: 'Date & Time (UTC)' },
    { key: 'user_name', label: 'User' },
    { key: 'branch_name', label: 'Branch' },
    { key: 'action', label: 'Action' },
    { key: 'table_name', label: 'Table' },
    { key: 'record_id', label: 'Record ID' },
    { key: 'details', label: 'Details' },
    { key: 'ip_address', label: 'IP Address' },
  ], rows);
});

module.exports = { listLogs, exportLogs };
