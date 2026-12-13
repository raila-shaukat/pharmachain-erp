const { query, withTransaction } = require('../config/db');
const { logAction } = require('../utils/auditLogger');
const { takeFromStock } = require('../utils/stockHelpers');
const { handler, HttpError, toId, positiveInt, assertBranchAccess } = require('../utils/http');

const createSale = handler(async (req, res) => {
  const { items } = req.body;
  const customerId = req.body.customer_id ? toId(req.body.customer_id) : null;
  if (!Array.isArray(items) || items.length === 0) throw new HttpError(400, 'items array is required');
  const branchId = toId(req.user.branch_id);
  if (!branchId) throw new HttpError(400, 'This account has no branch assigned');

  // Merge duplicate lines of the same medicine so stock is checked against the combined quantity.
  const wanted = new Map();
  for (const item of items) {
    const medicineId = toId(item.medicine_id);
    const quantity = positiveInt(item.quantity);
    if (!medicineId || !quantity || quantity > 100000) {
      throw new HttpError(400, 'Each item requires a medicine_id and positive integer quantity');
    }
    wanted.set(medicineId, (wanted.get(medicineId) || 0) + quantity);
  }

  if (req.body.customer_id && !customerId) throw new HttpError(400, 'Invalid customer');
  if (customerId) {
    const c = await query('SELECT id FROM customers WHERE id = ? AND branch_id = ?', [customerId, branchId]);
    if (!c.length) throw new HttpError(400, 'Customer does not belong to this branch');
  }

  const result = await withTransaction(async (conn) => {
    let total = 0;
    const priced = [];
    for (const [medicineId, quantity] of wanted) {
      const [rows] = await conn.query('SELECT unit_price, name FROM medicines WHERE id = ?', [medicineId]);
      if (!rows.length) throw new HttpError(400, `Medicine ${medicineId} does not exist`);
      const unitPrice = Number(rows[0].unit_price); // price always comes from the database, never from the browser
      const subtotal = Math.round(unitPrice * quantity * 100) / 100;
      total += subtotal;
      priced.push({ medicineId, name: rows[0].name, quantity, unitPrice, subtotal });
    }
    total = Math.round(total * 100) / 100;

    const [sale] = await conn.query(
      'INSERT INTO sales (branch_id, user_id, customer_id, total_amount) VALUES (?, ?, ?, ?)',
      [branchId, req.user.id, customerId, total]
    );
    for (const p of priced) {
      const used = await takeFromStock(conn, { branchId, medicineId: p.medicineId, qty: p.quantity });
      if (!used) throw new HttpError(400, `Insufficient (non-expired) stock for ${p.name}`);
      const [si] = await conn.query(
        'INSERT INTO sale_items (sale_id, medicine_id, quantity, unit_price, subtotal) VALUES (?, ?, ?, ?, ?)',
        [sale.insertId, p.medicineId, p.quantity, p.unitPrice, p.subtotal]
      );
      for (const u of used) {
        await conn.query(
          `INSERT INTO sale_item_allocations (sale_item_id, stock_id, branch_id, medicine_id, batch_no, expiry_date, quantity)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [si.insertId, u.stock_id, branchId, p.medicineId, u.batch_no, u.expiry_date, u.quantity]
        );
      }
    }
    return { saleId: sale.insertId, total };
  });

  await logAction({ userId: req.user.id, branchId, action: 'CREATE_SALE', tableName: 'sales', recordId: result.saleId, details: `total ${result.total}`, ipAddress: req.ip });
  res.status(201).json({ success: true, sale_id: result.saleId, total_amount: result.total });
});

const listSales = handler(async (req, res) => {
  const isSuperAdmin = req.user.role === 'SUPER_ADMIN';
  const sales = await query(
    `SELECT s.id, s.branch_id, b.name AS branch_name, s.user_id, u.name AS user_name,
            s.customer_id, c.name AS customer_name, s.sale_date, s.sale_date AS created_at, s.total_amount
     FROM sales s
     JOIN branches b ON b.id = s.branch_id
     LEFT JOIN users u ON u.id = s.user_id
     LEFT JOIN customers c ON c.id = s.customer_id
     ${isSuperAdmin ? '' : 'WHERE s.branch_id = ?'}
     ORDER BY s.id DESC LIMIT 2000`,
    isSuperAdmin ? [] : [req.user.branch_id]
  );
  if (sales.length) {
    const items = await query(
      `SELECT si.sale_id, si.medicine_id, m.name AS medicine_name, si.quantity, si.unit_price, si.subtotal
       FROM sale_items si JOIN medicines m ON m.id = si.medicine_id
       WHERE si.sale_id IN (?) ORDER BY si.id`,
      [sales.map((s) => s.id)]
    );
    const bySale = new Map();
    items.forEach((it) => {
      if (!bySale.has(it.sale_id)) bySale.set(it.sale_id, []);
      bySale.get(it.sale_id).push(it);
    });
    sales.forEach((s) => { s.items = bySale.get(s.id) || []; });
  }
  res.json({ success: true, sales });
});

// Cancel (void) a sale: the exact units go back to the exact batches they came from.
const deleteSale = handler(async (req, res) => {
  const id = toId(req.params.id);
  if (!id) throw new HttpError(400, 'Invalid sale id');
  const rows = await query('SELECT id, branch_id, total_amount FROM sales WHERE id = ?', [id]);
  if (!rows.length) throw new HttpError(404, 'Sale not found');
  assertBranchAccess(req, rows[0].branch_id);

  await withTransaction(async (conn) => {
    const [allocs] = await conn.query(
      `SELECT a.* FROM sale_item_allocations a
       JOIN sale_items si ON si.id = a.sale_item_id WHERE si.sale_id = ?`, [id]
    );
    for (const a of allocs) {
      const [upd] = await conn.query('UPDATE stock SET quantity = quantity + ? WHERE id = ?', [a.quantity, a.stock_id]);
      if (!upd.affectedRows) {
        // The batch row was deleted after the sale: recreate it so no units are lost.
        await conn.query(
          'INSERT INTO stock (branch_id, medicine_id, quantity, batch_no, expiry_date) VALUES (?, ?, ?, ?, ?)',
          [a.branch_id, a.medicine_id, a.quantity, a.batch_no, a.expiry_date]
        );
      }
    }
    await conn.query('DELETE FROM sales WHERE id = ?', [id]); // items + allocations cascade
  });
  await logAction({ userId: req.user.id, branchId: rows[0].branch_id, action: 'VOID_SALE', tableName: 'sales', recordId: id, details: `total ${rows[0].total_amount}`, ipAddress: req.ip });
  res.json({ success: true, message: 'Sale cancelled and stock restored' });
});

module.exports = { createSale, listSales, deleteSale };
