const { query, withTransaction } = require('../config/db');
const { logAction } = require('../utils/auditLogger');
const { addToStock, takeFromStock } = require('../utils/stockHelpers');
const { handler, HttpError, toId, positiveInt } = require('../utils/http');

const SELECT_TRANSFER = `
  SELECT t.id, t.from_branch_id, fb.name AS from_branch_name, t.to_branch_id, tb.name AS to_branch_name,
         t.medicine_id, m.name AS medicine_name, t.quantity, t.status, t.requested_by,
         t.transfer_date, t.transfer_date AS created_at
  FROM stock_transfers t
  JOIN branches fb ON fb.id = t.from_branch_id
  JOIN branches tb ON tb.id = t.to_branch_id
  JOIN medicines m ON m.id = t.medicine_id`;

async function readTransferBody(req, existing) {
  const fromBranch = req.user.role === 'SUPER_ADMIN'
    ? toId(req.body.from_branch_id !== undefined ? req.body.from_branch_id : existing && existing.from_branch_id)
    : toId(req.user.branch_id);
  const toBranch = toId(req.body.to_branch_id !== undefined ? req.body.to_branch_id : existing && existing.to_branch_id);
  const medicineId = toId(req.body.medicine_id !== undefined ? req.body.medicine_id : existing && existing.medicine_id);
  const quantity = positiveInt(req.body.quantity !== undefined ? req.body.quantity : existing && existing.quantity);
  if (!fromBranch || !toBranch || !medicineId || !quantity) {
    throw new HttpError(400, 'to_branch_id, medicine_id and a positive whole-number quantity are required');
  }
  if (fromBranch === toBranch) throw new HttpError(400, 'Cannot transfer to the same branch');
  const [branches, medicine] = await Promise.all([
    query('SELECT id FROM branches WHERE id IN (?)', [[fromBranch, toBranch]]),
    query('SELECT id FROM medicines WHERE id = ?', [medicineId]),
  ]);
  if (branches.length !== 2) throw new HttpError(400, 'Selected branch does not exist');
  if (!medicine.length) throw new HttpError(400, 'Selected medicine does not exist');
  const avail = await query(
    `SELECT IFNULL(SUM(quantity), 0) AS total FROM stock
     WHERE branch_id = ? AND medicine_id = ? AND (expiry_date IS NULL OR expiry_date >= CURDATE())`,
    [fromBranch, medicineId]
  );
  if (Number(avail[0].total) < quantity) {
    throw new HttpError(400, `Sending branch only has ${avail[0].total} valid (non-expired) units of this medicine`);
  }
  return { fromBranch, toBranch, medicineId, quantity };
}

// MODULE 1: Stock Transfer between branches.
const requestTransfer = handler(async (req, res) => {
  const t = await readTransferBody(req, null);
  const result = await query(
    `INSERT INTO stock_transfers (from_branch_id, to_branch_id, medicine_id, quantity, status, requested_by)
     VALUES (?, ?, ?, ?, 'PENDING', ?)`,
    [t.fromBranch, t.toBranch, t.medicineId, t.quantity, req.user.id]
  );
  await logAction({ userId: req.user.id, branchId: t.fromBranch, action: 'REQUEST_TRANSFER', tableName: 'stock_transfers', recordId: result.insertId, ipAddress: req.ip });
  res.status(201).json({ success: true, id: result.insertId });
});

async function loadTransfer(req) {
  const id = toId(req.params.id);
  if (!id) throw new HttpError(400, 'Invalid transfer id');
  const rows = await query('SELECT * FROM stock_transfers WHERE id = ?', [id]);
  if (!rows.length) throw new HttpError(404, 'Transfer not found');
  const tr = rows[0];
  if (req.user.role !== 'SUPER_ADMIN' && Number(req.user.branch_id) !== Number(tr.from_branch_id)) {
    throw new HttpError(403, 'Only the sending branch or Super Admin can manage this transfer');
  }
  return tr;
}

const approveTransfer = handler(async (req, res) => {
  const tr = await loadTransfer(req);
  await withTransaction(async (conn) => {
    const [locked] = await conn.query('SELECT status FROM stock_transfers WHERE id = ? FOR UPDATE', [tr.id]);
    if (locked[0].status !== 'PENDING') throw new HttpError(400, 'Transfer already processed');
    const used = await takeFromStock(conn, { branchId: tr.from_branch_id, medicineId: tr.medicine_id, qty: tr.quantity });
    if (!used) throw new HttpError(400, 'Insufficient stock at the sending branch');
    // Batch number and expiry travel with the units to the receiving branch.
    for (const u of used) {
      await addToStock(conn, {
        branchId: tr.to_branch_id, medicineId: tr.medicine_id, qty: u.quantity,
        batchNo: u.batch_no, expiryDate: u.expiry_date,
      });
    }
    await conn.query(`UPDATE stock_transfers SET status = 'COMPLETED' WHERE id = ?`, [tr.id]);
  });
  await logAction({ userId: req.user.id, branchId: tr.from_branch_id, action: 'APPROVE_TRANSFER', tableName: 'stock_transfers', recordId: tr.id, ipAddress: req.ip });
  res.json({ success: true, message: 'Transfer completed' });
});

const rejectTransfer = handler(async (req, res) => {
  const tr = await loadTransfer(req);
  if (tr.status !== 'PENDING') throw new HttpError(400, 'Only pending transfers can be rejected');
  await query(`UPDATE stock_transfers SET status = 'REJECTED' WHERE id = ?`, [tr.id]);
  await logAction({ userId: req.user.id, branchId: tr.from_branch_id, action: 'REJECT_TRANSFER', tableName: 'stock_transfers', recordId: tr.id, ipAddress: req.ip });
  res.json({ success: true, message: 'Transfer rejected' });
});

const updateTransfer = handler(async (req, res) => {
  const tr = await loadTransfer(req);
  if (tr.status !== 'PENDING') throw new HttpError(400, 'Only pending transfers can be edited');
  const t = await readTransferBody(req, tr);
  await query(
    'UPDATE stock_transfers SET from_branch_id = ?, to_branch_id = ?, medicine_id = ?, quantity = ? WHERE id = ?',
    [t.fromBranch, t.toBranch, t.medicineId, t.quantity, tr.id]
  );
  await logAction({ userId: req.user.id, branchId: t.fromBranch, action: 'UPDATE_TRANSFER', tableName: 'stock_transfers', recordId: tr.id, ipAddress: req.ip });
  res.json({ success: true });
});

const deleteTransfer = handler(async (req, res) => {
  const tr = await loadTransfer(req);
  if (tr.status === 'COMPLETED') throw new HttpError(400, 'A completed transfer has already moved stock and cannot be deleted.');
  await query('DELETE FROM stock_transfers WHERE id = ?', [tr.id]);
  await logAction({ userId: req.user.id, branchId: tr.from_branch_id, action: 'DELETE_TRANSFER', tableName: 'stock_transfers', recordId: tr.id, ipAddress: req.ip });
  res.json({ success: true });
});

const listTransfers = handler(async (req, res) => {
  const isSuperAdmin = req.user.role === 'SUPER_ADMIN';
  const rows = await query(
    `${SELECT_TRANSFER}
     ${isSuperAdmin ? '' : 'WHERE t.from_branch_id = ? OR t.to_branch_id = ?'}
     ORDER BY t.id DESC`,
    isSuperAdmin ? [] : [req.user.branch_id, req.user.branch_id]
  );
  res.json({ success: true, transfers: rows });
});

module.exports = { requestTransfer, approveTransfer, rejectTransfer, updateTransfer, deleteTransfer, listTransfers };
