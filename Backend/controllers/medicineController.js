const { query } = require('../config/db');
const { logAction } = require('../utils/auditLogger');
const { handler, HttpError, toId, str } = require('../utils/http');

function readMedicine(body, requireAll) {
  const name = str(body.name, 150);
  const category = str(body.category, 50);
  if (requireAll && (!name || body.unit_price === undefined || body.unit_price === null || body.unit_price === '')) {
    throw new HttpError(400, 'name and unit_price are required');
  }
  if (body.name !== undefined && !name) throw new HttpError(400, 'Medicine name cannot be empty');
  let price;
  if (body.unit_price !== undefined) {
    price = Number(body.unit_price);
    if (!Number.isFinite(price) || price <= 0 || price > 99999999) throw new HttpError(400, 'Unit price must be a positive number');
    price = Math.round(price * 100) / 100;
  }
  return { name, category, price, rx: body.requires_prescription === undefined ? undefined : (body.requires_prescription ? 1 : 0) };
}

const listMedicines = handler(async (req, res) => {
  const rows = await query('SELECT id, name, category, unit_price, requires_prescription FROM medicines ORDER BY id');
  res.json({ success: true, medicines: rows });
});

const createMedicine = handler(async (req, res) => {
  const { name, category, price, rx } = readMedicine(req.body, true);
  const dup = await query('SELECT id FROM medicines WHERE LOWER(name) = LOWER(?) AND IFNULL(LOWER(category), \'\') = IFNULL(LOWER(?), \'\')', [name, category]);
  if (dup.length) throw new HttpError(409, 'This medicine already exists in the catalog');
  const result = await query(
    'INSERT INTO medicines (name, category, unit_price, requires_prescription) VALUES (?, ?, ?, ?)',
    [name, category, price, rx || 0]
  );
  await logAction({ userId: req.user.id, branchId: req.user.branch_id, action: 'CREATE_MEDICINE', tableName: 'medicines', recordId: result.insertId, details: name, ipAddress: req.ip });
  res.status(201).json({ success: true, id: result.insertId });
});

const updateMedicine = handler(async (req, res) => {
  const id = toId(req.params.id);
  if (!id) throw new HttpError(400, 'Invalid medicine id');
  const existing = await query('SELECT id FROM medicines WHERE id = ?', [id]);
  if (!existing.length) throw new HttpError(404, 'Medicine not found');
  const { name, category, price, rx } = readMedicine(req.body, false);
  const sets = [];
  const params = [];
  if (name) { sets.push('name = ?'); params.push(name); }
  if (req.body.category !== undefined) { sets.push('category = ?'); params.push(category); }
  if (price !== undefined) { sets.push('unit_price = ?'); params.push(price); }
  if (rx !== undefined) { sets.push('requires_prescription = ?'); params.push(rx); }
  if (!sets.length) throw new HttpError(400, 'Nothing to update');
  await query(`UPDATE medicines SET ${sets.join(', ')} WHERE id = ?`, [...params, id]);
  await logAction({ userId: req.user.id, branchId: req.user.branch_id, action: 'UPDATE_MEDICINE', tableName: 'medicines', recordId: id, ipAddress: req.ip });
  res.json({ success: true });
});

const deleteMedicine = handler(async (req, res) => {
  const id = toId(req.params.id);
  if (!id) throw new HttpError(400, 'Invalid medicine id');
  const existing = await query('SELECT id, name FROM medicines WHERE id = ?', [id]);
  if (!existing.length) throw new HttpError(404, 'Medicine not found');
  try {
    await query('DELETE FROM medicines WHERE id = ?', [id]);
  } catch (err) {
    if (err.code === 'ER_ROW_IS_REFERENCED_2') {
      throw new HttpError(409, 'This medicine is used in stock, sales or orders and cannot be deleted.');
    }
    throw err;
  }
  await logAction({ userId: req.user.id, branchId: req.user.branch_id, action: 'DELETE_MEDICINE', tableName: 'medicines', recordId: id, details: existing[0].name, ipAddress: req.ip });
  res.json({ success: true });
});

module.exports = { listMedicines, createMedicine, updateMedicine, deleteMedicine };
