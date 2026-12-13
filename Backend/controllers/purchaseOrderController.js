const { query, withTransaction } = require('../config/db');
const { logAction } = require('../utils/auditLogger');
const { validateExpiry } = require('../utils/dates');
const { addToStock } = require('../utils/stockHelpers');
const { handler, HttpError, toId, str, writeBranch, assertBranchAccess } = require('../utils/http');

function readItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new HttpError(400, 'At least one item is required');
  }
  return items.map((item) => {
    const medicineId = toId(item.medicine_id);
    const quantity = Number(item.quantity);
    const unitCost = Number(item.unit_cost);
    if (!medicineId || !Number.isInteger(quantity) || quantity <= 0 || !Number.isFinite(unitCost) || unitCost < 0) {
      throw new HttpError(400, 'Each item needs a medicine, a positive whole-number quantity and a non-negative unit cost');
    }
    return { medicineId, quantity, unitCost: Math.round(unitCost * 100) / 100 };
  });
}

async function assertMedicinesExist(items) {
  const ids = [...new Set(items.map((i) => i.medicineId))];
  const rows = await query('SELECT id FROM medicines WHERE id IN (?)', [ids]);
  if (rows.length !== ids.length) throw new HttpError(400, 'One or more selected medicines do not exist');
}

const listPurchaseOrders = handler(async (req, res) => {
  const isSuperAdmin = req.user.role === 'SUPER_ADMIN';
  const orders = await query(
    `SELECT po.id, po.branch_id, b.name AS branch_name, po.supplier_id, s.name AS supplier_name,
            po.order_date, po.order_date AS created_at, po.status,
            (SELECT IFNULL(SUM(i.quantity * i.unit_cost), 0) FROM purchase_order_items i WHERE i.po_id = po.id) AS total_amount
     FROM purchase_orders po
     JOIN branches b ON b.id = po.branch_id
     JOIN suppliers s ON s.id = po.supplier_id
     ${isSuperAdmin ? '' : 'WHERE po.branch_id = ?'}
     ORDER BY po.id DESC`,
    isSuperAdmin ? [] : [req.user.branch_id]
  );
  if (orders.length) {
    const items = await query(
      `SELECT i.id, i.po_id, i.medicine_id, m.name AS medicine_name, i.quantity, i.unit_cost
       FROM purchase_order_items i JOIN medicines m ON m.id = i.medicine_id
       WHERE i.po_id IN (?) ORDER BY i.id`,
      [orders.map((o) => o.id)]
    );
    const byPo = new Map();
    items.forEach((it) => {
      if (!byPo.has(it.po_id)) byPo.set(it.po_id, []);
      byPo.get(it.po_id).push(it);
    });
    orders.forEach((o) => { o.items = byPo.get(o.id) || []; });
  }
  res.json({ success: true, purchase_orders: orders });
});

const createPurchaseOrder = handler(async (req, res) => {
  const supplierId = toId(req.body.supplier_id);
  if (!supplierId) throw new HttpError(400, 'supplier_id is required');
  const items = readItems(req.body.items);
  const branchId = writeBranch(req);
  if (!branchId) throw new HttpError(400, 'branch_id is required');
  const [supplier, branch] = await Promise.all([
    query('SELECT id FROM suppliers WHERE id = ?', [supplierId]),
    query('SELECT id FROM branches WHERE id = ?', [branchId]),
  ]);
  if (!supplier.length) throw new HttpError(400, 'Selected supplier does not exist');
  if (!branch.length) throw new HttpError(400, 'Selected branch does not exist');
  await assertMedicinesExist(items);

  const poId = await withTransaction(async (conn) => {
    const [po] = await conn.query(
      `INSERT INTO purchase_orders (branch_id, supplier_id, status) VALUES (?, ?, 'PENDING')`,
      [branchId, supplierId]
    );
    for (const it of items) {
      await conn.query(
        'INSERT INTO purchase_order_items (po_id, medicine_id, quantity, unit_cost) VALUES (?, ?, ?, ?)',
        [po.insertId, it.medicineId, it.quantity, it.unitCost]
      );
    }
    return po.insertId;
  });
  await logAction({ userId: req.user.id, branchId, action: 'CREATE_PURCHASE_ORDER', tableName: 'purchase_orders', recordId: poId, ipAddress: req.ip });
  res.status(201).json({ success: true, id: poId });
});

async function loadOrder(req) {
  const id = toId(req.params.id);
  if (!id) throw new HttpError(400, 'Invalid purchase order id');
  const rows = await query('SELECT id, branch_id, status FROM purchase_orders WHERE id = ?', [id]);
  if (!rows.length) throw new HttpError(404, 'Purchase order not found');
  assertBranchAccess(req, rows[0].branch_id);
  return rows[0];
}

// Edit a PENDING order (change supplier and/or replace its items).
const updatePurchaseOrder = handler(async (req, res) => {
  const po = await loadOrder(req);
  if (po.status !== 'PENDING') throw new HttpError(400, `Only PENDING orders can be edited (this one is ${po.status}).`);
  let supplierId = null;
  if (req.body.supplier_id !== undefined) {
    supplierId = toId(req.body.supplier_id);
    const s = supplierId ? await query('SELECT id FROM suppliers WHERE id = ?', [supplierId]) : [];
    if (!s.length) throw new HttpError(400, 'Selected supplier does not exist');
  }
  const items = req.body.items !== undefined ? readItems(req.body.items) : null;
  if (!supplierId && !items) throw new HttpError(400, 'Nothing to update');
  if (items) await assertMedicinesExist(items);

  await withTransaction(async (conn) => {
    if (supplierId) await conn.query('UPDATE purchase_orders SET supplier_id = ? WHERE id = ?', [supplierId, po.id]);
    if (items) {
      await conn.query('DELETE FROM purchase_order_items WHERE po_id = ?', [po.id]);
      for (const it of items) {
        await conn.query(
          'INSERT INTO purchase_order_items (po_id, medicine_id, quantity, unit_cost) VALUES (?, ?, ?, ?)',
          [po.id, it.medicineId, it.quantity, it.unitCost]
        );
      }
    }
  });
  await logAction({ userId: req.user.id, branchId: po.branch_id, action: 'UPDATE_PURCHASE_ORDER', tableName: 'purchase_orders', recordId: po.id, ipAddress: req.ip });
  res.json({ success: true });
});

const cancelPurchaseOrder = handler(async (req, res) => {
  const po = await loadOrder(req);
  if (po.status !== 'PENDING') throw new HttpError(400, `Only PENDING orders can be cancelled (this one is ${po.status}).`);
  await query(`UPDATE purchase_orders SET status = 'CANCELLED' WHERE id = ?`, [po.id]);
  await logAction({ userId: req.user.id, branchId: po.branch_id, action: 'CANCEL_PURCHASE_ORDER', tableName: 'purchase_orders', recordId: po.id, ipAddress: req.ip });
  res.json({ success: true, message: 'Purchase order cancelled' });
});

const deletePurchaseOrder = handler(async (req, res) => {
  const po = await loadOrder(req);
  if (po.status === 'RECEIVED') throw new HttpError(400, 'A received order has already added stock and cannot be deleted.');
  await query('DELETE FROM purchase_orders WHERE id = ?', [po.id]); // items are removed by ON DELETE CASCADE
  await logAction({ userId: req.user.id, branchId: po.branch_id, action: 'DELETE_PURCHASE_ORDER', tableName: 'purchase_orders', recordId: po.id, ipAddress: req.ip });
  res.json({ success: true });
});

// Marks a PO as RECEIVED and adds its items into that branch's stock.
// Optional body: { batch_no, expiry_date, items: [{ medicine_id, batch_no, expiry_date }] }
const receivePurchaseOrder = handler(async (req, res) => {
  const po = await loadOrder(req);
  if (po.status === 'RECEIVED') throw new HttpError(400, 'Already received');
  if (po.status === 'CANCELLED') throw new HttpError(400, 'A cancelled order cannot be received');

  const overrides = new Map();
  (Array.isArray(req.body.items) ? req.body.items : []).forEach((o) => {
    if (toId(o.medicine_id)) overrides.set(Number(o.medicine_id), o);
  });
  const globalExpiry = str(req.body.expiry_date, 10);
  const globalBatch = str(req.body.batch_no, 50);
  for (const e of [globalExpiry, ...[...overrides.values()].map((o) => str(o.expiry_date, 10))]) {
    const err = validateExpiry(e);
    if (err) throw new HttpError(400, err);
  }

  await withTransaction(async (conn) => {
    const [locked] = await conn.query('SELECT status FROM purchase_orders WHERE id = ? FOR UPDATE', [po.id]);
    if (locked[0].status !== 'PENDING') throw new HttpError(400, `This order is already ${locked[0].status}`);
    const [items] = await conn.query('SELECT medicine_id, quantity FROM purchase_order_items WHERE po_id = ?', [po.id]);
    for (const item of items) {
      const o = overrides.get(Number(item.medicine_id)) || {};
      await addToStock(conn, {
        branchId: po.branch_id,
        medicineId: item.medicine_id,
        qty: item.quantity,
        batchNo: str(o.batch_no, 50) || globalBatch || `PO${po.id}-${item.medicine_id}`,
        expiryDate: str(o.expiry_date, 10) || globalExpiry || null,
      });
    }
    await conn.query(`UPDATE purchase_orders SET status = 'RECEIVED' WHERE id = ?`, [po.id]);
  });
  await logAction({ userId: req.user.id, branchId: po.branch_id, action: 'RECEIVE_PURCHASE_ORDER', tableName: 'purchase_orders', recordId: po.id, ipAddress: req.ip });
  res.json({ success: true, message: 'Purchase order received and stock updated' });
});

module.exports = { createPurchaseOrder, receivePurchaseOrder, listPurchaseOrders, updatePurchaseOrder, cancelPurchaseOrder, deletePurchaseOrder };
