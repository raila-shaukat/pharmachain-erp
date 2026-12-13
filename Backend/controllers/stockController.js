const { query } = require('../config/db');
const { logAction } = require('../utils/auditLogger');
const { validateExpiry } = require('../utils/dates');
const { handler, HttpError, toId, positiveInt, str, writeBranch, assertBranchAccess } = require('../utils/http');

const listStock = handler(async (req, res) => {
  const isSuperAdmin = req.user.role === 'SUPER_ADMIN';
  const rows = await query(
    `SELECT s.id, s.branch_id, b.name AS branch_name, s.medicine_id, m.name AS medicine_name,
            s.quantity, s.batch_no, s.expiry_date
     FROM stock s
     JOIN medicines m ON m.id = s.medicine_id
     JOIN branches b ON b.id = s.branch_id
     ${isSuperAdmin ? '' : 'WHERE s.branch_id = ?'}
     ORDER BY s.id`,
    isSuperAdmin ? [] : [req.user.branch_id]
  );
  res.json({ success: true, stock: rows });
});

// Branch isolation lives here: a Branch Admin can only ever write to their own
// branch_id, taken from the signed JWT, never from the request body.
const addStock = handler(async (req, res) => {
  const medicineId = toId(req.body.medicine_id);
  const quantity = positiveInt(req.body.quantity);
  if (!medicineId || !quantity) throw new HttpError(400, 'medicine_id and a positive whole-number quantity are required');
  const expiry = str(req.body.expiry_date, 10);
  const expiryError = validateExpiry(expiry);
  if (expiryError) throw new HttpError(400, expiryError);
  const branchId = writeBranch(req);
  if (!branchId) throw new HttpError(400, 'branch_id is required');
  const [branch, medicine] = await Promise.all([
    query('SELECT id FROM branches WHERE id = ?', [branchId]),
    query('SELECT id FROM medicines WHERE id = ?', [medicineId]),
  ]);
  if (!branch.length) throw new HttpError(400, 'Selected branch does not exist');
  if (!medicine.length) throw new HttpError(400, 'Selected medicine does not exist');

  const result = await query(
    'INSERT INTO stock (branch_id, medicine_id, quantity, batch_no, expiry_date) VALUES (?, ?, ?, ?, ?)',
    [branchId, medicineId, quantity, str(req.body.batch_no, 50), expiry]
  );
  await logAction({ userId: req.user.id, branchId, action: 'ADD_STOCK', tableName: 'stock', recordId: result.insertId, details: `medicine ${medicineId} x${quantity}`, ipAddress: req.ip });
  res.status(201).json({ success: true, id: result.insertId });
});

async function loadBatch(req) {
  const id = toId(req.params.id);
  if (!id) throw new HttpError(400, 'Invalid stock id');
  const rows = await query('SELECT id, branch_id, quantity, expiry_date FROM stock WHERE id = ?', [id]);
  if (!rows.length) throw new HttpError(404, 'Stock batch not found');
  assertBranchAccess(req, rows[0].branch_id);
  return rows[0];
}

const updateStock = handler(async (req, res) => {
  const batch = await loadBatch(req);
  const sets = [];
  const params = [];
  if (req.body.quantity !== undefined) {
    const q = Number(req.body.quantity);
    if (!Number.isInteger(q) || q < 0) throw new HttpError(400, 'Quantity must be a whole number (0 or more)');
    sets.push('quantity = ?'); params.push(q);
  }
  if (req.body.batch_no !== undefined) { sets.push('batch_no = ?'); params.push(str(req.body.batch_no, 50)); }
  if (req.body.expiry_date !== undefined) {
    const expiry = str(req.body.expiry_date, 10);
    // Only re-validate when the date is actually being changed (an old batch may legitimately be expired).
    const current = batch.expiry_date ? String(batch.expiry_date).slice(0, 10) : null;
    if (expiry !== current) {
      const err = validateExpiry(expiry);
      if (err) throw new HttpError(400, err);
    }
    sets.push('expiry_date = ?'); params.push(expiry);
  }
  if (!sets.length) throw new HttpError(400, 'Nothing to update');
  await query(`UPDATE stock SET ${sets.join(', ')} WHERE id = ?`, [...params, batch.id]);
  await logAction({ userId: req.user.id, branchId: batch.branch_id, action: 'UPDATE_STOCK', tableName: 'stock', recordId: batch.id, ipAddress: req.ip });
  res.json({ success: true });
});

const deleteStock = handler(async (req, res) => {
  const batch = await loadBatch(req);
  await query('DELETE FROM stock WHERE id = ?', [batch.id]);
  await logAction({ userId: req.user.id, branchId: batch.branch_id, action: 'DELETE_STOCK', tableName: 'stock', recordId: batch.id, ipAddress: req.ip });
  res.json({ success: true });
});

module.exports = { listStock, addStock, updateStock, deleteStock };
