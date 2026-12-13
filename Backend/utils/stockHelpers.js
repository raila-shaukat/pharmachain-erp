// Shared stock helpers used inside transactions (conn = mysql2 connection).

// Add `qty` units to a branch's stock. If the very same batch (same medicine, batch number
// and expiry date) already exists in that branch it is topped up, otherwise a new batch row is created.
async function addToStock(conn, { branchId, medicineId, qty, batchNo = null, expiryDate = null }) {
  const [found] = await conn.query(
    `SELECT id FROM stock
     WHERE branch_id = ? AND medicine_id = ? AND batch_no <=> ? AND expiry_date <=> ?
     LIMIT 1 FOR UPDATE`,
    [branchId, medicineId, batchNo, expiryDate]
  );
  if (found.length) {
    await conn.query('UPDATE stock SET quantity = quantity + ? WHERE id = ?', [qty, found[0].id]);
    return found[0].id;
  }
  const [ins] = await conn.query(
    'INSERT INTO stock (branch_id, medicine_id, quantity, batch_no, expiry_date) VALUES (?, ?, ?, ?, ?)',
    [branchId, medicineId, qty, batchNo, expiryDate]
  );
  return ins.insertId;
}

// Take `qty` units out of a branch's NON-EXPIRED batches, earliest expiry first (FEFO).
// Returns the list of batches used: [{ stock_id, batch_no, expiry_date, quantity }].
// Returns null (and changes nothing) if there is not enough stock.
async function takeFromStock(conn, { branchId, medicineId, qty }) {
  const [batches] = await conn.query(
    `SELECT id, quantity, batch_no, expiry_date FROM stock
     WHERE branch_id = ? AND medicine_id = ? AND quantity > 0
       AND (expiry_date IS NULL OR expiry_date >= CURDATE())
     ORDER BY expiry_date IS NULL, expiry_date, id FOR UPDATE`,
    [branchId, medicineId]
  );
  let remaining = qty;
  const used = [];
  for (const batch of batches) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, Number(batch.quantity));
    used.push({ stock_id: batch.id, batch_no: batch.batch_no, expiry_date: batch.expiry_date, quantity: take });
    remaining -= take;
  }
  if (remaining > 0) return null;
  for (const u of used) {
    await conn.query('UPDATE stock SET quantity = quantity - ? WHERE id = ?', [u.quantity, u.stock_id]);
  }
  return used;
}

module.exports = { addToStock, takeFromStock };
