const { query } = require('../config/db');
const { logAction } = require('../utils/auditLogger');
const { validateNotFuture, todayStr } = require('../utils/dates');
const { handler, HttpError, toId, str, writeBranch, assertBranchAccess } = require('../utils/http');

function readAmount(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 999999999) {
    throw new HttpError(400, 'Amount must be a positive number');
  }
  return Math.round(amount * 100) / 100;
}

// 'YYYY-MM-DD' -> DATETIME. Today keeps the current time; other days are stored at 12:00 UTC.
function recordDateValue(dateStr) {
  if (!dateStr) return new Date();
  if (dateStr === todayStr()) return new Date();
  return new Date(`${dateStr}T12:00:00Z`);
}

// MODULE 2: Finance / expense records and reports, per branch.
const createFinanceRecord = handler(async (req, res) => {
  const category = str(req.body.category, 50);
  if (!category) throw new HttpError(400, 'category and a positive amount are required');
  const amount = readAmount(req.body.amount);
  const dateStr = str(req.body.record_date, 10);
  const dateError = validateNotFuture(dateStr, 'Record date');
  if (dateError) throw new HttpError(400, dateError);
  const branchId = writeBranch(req);
  if (!branchId) throw new HttpError(400, 'branch_id is required');
  const b = await query('SELECT id FROM branches WHERE id = ?', [branchId]);
  if (!b.length) throw new HttpError(400, 'Selected branch does not exist');

  const result = await query(
    'INSERT INTO finance_records (branch_id, category, amount, description, record_date) VALUES (?, ?, ?, ?, ?)',
    [branchId, category, amount, str(req.body.description, 255), recordDateValue(dateStr)]
  );
  await logAction({ userId: req.user.id, branchId, action: 'CREATE_FINANCE_RECORD', tableName: 'finance_records', recordId: result.insertId, details: `${category} ${amount}`, ipAddress: req.ip });
  res.status(201).json({ success: true, id: result.insertId });
});

const listFinanceRecords = handler(async (req, res) => {
  const isSuperAdmin = req.user.role === 'SUPER_ADMIN';
  const rows = await query(
    `SELECT f.id, f.branch_id, b.name AS branch_name, f.category, f.amount, f.record_date, f.description
     FROM finance_records f JOIN branches b ON b.id = f.branch_id
     ${isSuperAdmin ? '' : 'WHERE f.branch_id = ?'} ORDER BY f.record_date DESC, f.id DESC`,
    isSuperAdmin ? [] : [req.user.branch_id]
  );
  res.json({ success: true, records: rows });
});

const financeSummary = handler(async (req, res) => {
  const isSuperAdmin = req.user.role === 'SUPER_ADMIN';
  const rows = await query(
    `SELECT f.branch_id, b.name AS branch_name, f.category, SUM(f.amount) AS total, SUM(f.amount) AS total_amount
     FROM finance_records f JOIN branches b ON b.id = f.branch_id
     ${isSuperAdmin ? '' : 'WHERE f.branch_id = ?'}
     GROUP BY f.branch_id, b.name, f.category ORDER BY f.branch_id, f.category`,
    isSuperAdmin ? [] : [req.user.branch_id]
  );
  res.json({ success: true, summary: rows });
});

async function loadRecord(req) {
  const id = toId(req.params.id);
  if (!id) throw new HttpError(400, 'Invalid finance record id');
  const rows = await query('SELECT id, branch_id FROM finance_records WHERE id = ?', [id]);
  if (!rows.length) throw new HttpError(404, 'Finance record not found');
  assertBranchAccess(req, rows[0].branch_id);
  return rows[0];
}

const updateFinanceRecord = handler(async (req, res) => {
  const rec = await loadRecord(req);
  const sets = [];
  const params = [];
  if (req.body.category !== undefined) {
    const category = str(req.body.category, 50);
    if (!category) throw new HttpError(400, 'Category cannot be empty');
    sets.push('category = ?'); params.push(category);
  }
  if (req.body.amount !== undefined) { sets.push('amount = ?'); params.push(readAmount(req.body.amount)); }
  if (req.body.description !== undefined) { sets.push('description = ?'); params.push(str(req.body.description, 255)); }
  if (req.body.record_date) {
    const dateStr = str(req.body.record_date, 10);
    const err = validateNotFuture(dateStr, 'Record date');
    if (err) throw new HttpError(400, err);
    sets.push('record_date = ?'); params.push(recordDateValue(dateStr));
  }
  if (!sets.length) throw new HttpError(400, 'Nothing to update');
  await query(`UPDATE finance_records SET ${sets.join(', ')} WHERE id = ?`, [...params, rec.id]);
  await logAction({ userId: req.user.id, branchId: rec.branch_id, action: 'UPDATE_FINANCE_RECORD', tableName: 'finance_records', recordId: rec.id, ipAddress: req.ip });
  res.json({ success: true });
});

const deleteFinanceRecord = handler(async (req, res) => {
  const rec = await loadRecord(req);
  await query('DELETE FROM finance_records WHERE id = ?', [rec.id]);
  await logAction({ userId: req.user.id, branchId: rec.branch_id, action: 'DELETE_FINANCE_RECORD', tableName: 'finance_records', recordId: rec.id, ipAddress: req.ip });
  res.json({ success: true });
});

module.exports = { createFinanceRecord, listFinanceRecords, financeSummary, updateFinanceRecord, deleteFinanceRecord };
