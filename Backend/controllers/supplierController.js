const { query } = require('../config/db');
const { logAction } = require('../utils/auditLogger');
const { handler, HttpError, toId, str } = require('../utils/http');
const { checkContact } = require('../utils/phone');

const listSuppliers = handler(async (req, res) => {
  const rows = await query('SELECT id, name, contact FROM suppliers ORDER BY id');
  res.json({ success: true, suppliers: rows });
});

const createSupplier = handler(async (req, res) => {
  const name = str(req.body.name, 150);
  if (!name) throw new HttpError(400, 'name is required');
  const dup = await query('SELECT id FROM suppliers WHERE LOWER(name) = LOWER(?)', [name]);
  if (dup.length) throw new HttpError(409, 'A supplier with this name already exists');
  const contact = checkContact(req.body.contact);
  if (contact.error) throw new HttpError(400, contact.error);
  const result = await query('INSERT INTO suppliers (name, contact) VALUES (?, ?)', [name, contact.value ? contact.value.slice(0, 100) : null]);
  await logAction({ userId: req.user.id, branchId: req.user.branch_id, action: 'CREATE_SUPPLIER', tableName: 'suppliers', recordId: result.insertId, details: name, ipAddress: req.ip });
  res.status(201).json({ success: true, id: result.insertId });
});

const updateSupplier = handler(async (req, res) => {
  const id = toId(req.params.id);
  if (!id) throw new HttpError(400, 'Invalid supplier id');
  const existing = await query('SELECT id FROM suppliers WHERE id = ?', [id]);
  if (!existing.length) throw new HttpError(404, 'Supplier not found');
  const sets = [];
  const params = [];
  if (req.body.name !== undefined) {
    const name = str(req.body.name, 150);
    if (!name) throw new HttpError(400, 'Supplier name cannot be empty');
    const dup = await query('SELECT id FROM suppliers WHERE LOWER(name) = LOWER(?) AND id <> ?', [name, id]);
    if (dup.length) throw new HttpError(409, 'Another supplier already uses this name');
    sets.push('name = ?'); params.push(name);
  }
  if (req.body.contact !== undefined) {
    const contact = checkContact(req.body.contact);
    if (contact.error) throw new HttpError(400, contact.error);
    sets.push('contact = ?'); params.push(contact.value ? contact.value.slice(0, 100) : null);
  }
  if (!sets.length) throw new HttpError(400, 'Nothing to update');
  await query(`UPDATE suppliers SET ${sets.join(', ')} WHERE id = ?`, [...params, id]);
  await logAction({ userId: req.user.id, branchId: req.user.branch_id, action: 'UPDATE_SUPPLIER', tableName: 'suppliers', recordId: id, ipAddress: req.ip });
  res.json({ success: true });
});

const deleteSupplier = handler(async (req, res) => {
  const id = toId(req.params.id);
  if (!id) throw new HttpError(400, 'Invalid supplier id');
  const existing = await query('SELECT id, name FROM suppliers WHERE id = ?', [id]);
  if (!existing.length) throw new HttpError(404, 'Supplier not found');
  try {
    await query('DELETE FROM suppliers WHERE id = ?', [id]);
  } catch (err) {
    if (err.code === 'ER_ROW_IS_REFERENCED_2') {
      throw new HttpError(409, 'This supplier has purchase orders and cannot be deleted.');
    }
    throw err;
  }
  await logAction({ userId: req.user.id, branchId: req.user.branch_id, action: 'DELETE_SUPPLIER', tableName: 'suppliers', recordId: id, details: existing[0].name, ipAddress: req.ip });
  res.json({ success: true });
});

module.exports = { listSuppliers, createSupplier, updateSupplier, deleteSupplier };
