const { query } = require('../config/db');
const { logAction } = require('../utils/auditLogger');
const { handler, HttpError, toId, str, writeBranch, assertBranchAccess } = require('../utils/http');
const { checkMobile } = require('../utils/phone');

const listCustomers = handler(async (req, res) => {
  const isSuperAdmin = req.user.role === 'SUPER_ADMIN';
  const rows = await query(
    `SELECT c.id, c.branch_id, b.name AS branch_name, c.name, c.phone
     FROM customers c LEFT JOIN branches b ON b.id = c.branch_id
     ${isSuperAdmin ? '' : 'WHERE c.branch_id = ?'} ORDER BY c.id`,
    isSuperAdmin ? [] : [req.user.branch_id]
  );
  res.json({ success: true, customers: rows });
});

// Cashiers, Branch Admins and Super Admin can all add customers.
// Non-Super-Admins are locked to the branch inside their JWT.
const createCustomer = handler(async (req, res) => {
  const name = str(req.body.name, 100);
  if (!name) throw new HttpError(400, 'Customer name is required');
  const checked = checkMobile(req.body.phone);
  if (checked.error) throw new HttpError(400, checked.error);
  const phone = checked.value;
  const branchId = writeBranch(req);
  if (!branchId) throw new HttpError(400, 'branch_id is required');
  const branch = await query('SELECT id FROM branches WHERE id = ?', [branchId]);
  if (!branch.length) throw new HttpError(400, 'Selected branch does not exist');
  const result = await query('INSERT INTO customers (branch_id, name, phone) VALUES (?, ?, ?)', [branchId, name, phone]);
  await logAction({ userId: req.user.id, branchId: req.user.branch_id, action: 'CREATE_CUSTOMER', tableName: 'customers', recordId: result.insertId, ipAddress: req.ip });
  res.status(201).json({ success: true, id: result.insertId });
});

async function loadCustomer(req) {
  const id = toId(req.params.id);
  if (!id) throw new HttpError(400, 'Invalid customer id');
  const rows = await query('SELECT id, branch_id, name FROM customers WHERE id = ?', [id]);
  if (!rows.length) throw new HttpError(404, 'Customer not found');
  assertBranchAccess(req, rows[0].branch_id);
  return rows[0];
}

const updateCustomer = handler(async (req, res) => {
  const customer = await loadCustomer(req);
  const sets = [];
  const params = [];
  if (req.body.name !== undefined) {
    const name = str(req.body.name, 100);
    if (!name) throw new HttpError(400, 'Customer name cannot be empty');
    sets.push('name = ?'); params.push(name);
  }
  if (req.body.phone !== undefined) {
    const checked = checkMobile(req.body.phone);
    if (checked.error) throw new HttpError(400, checked.error);
    sets.push('phone = ?'); params.push(checked.value);
  }
  if (req.user.role === 'SUPER_ADMIN' && req.body.branch_id !== undefined) {
    const branchId = toId(req.body.branch_id);
    const b = branchId ? await query('SELECT id FROM branches WHERE id = ?', [branchId]) : [];
    if (!b.length) throw new HttpError(400, 'Selected branch does not exist');
    sets.push('branch_id = ?'); params.push(branchId);
  }
  if (!sets.length) throw new HttpError(400, 'Nothing to update');
  await query(`UPDATE customers SET ${sets.join(', ')} WHERE id = ?`, [...params, customer.id]);
  await logAction({ userId: req.user.id, branchId: req.user.branch_id, action: 'UPDATE_CUSTOMER', tableName: 'customers', recordId: customer.id, ipAddress: req.ip });
  res.json({ success: true });
});

// Deleting is limited to Super Admin / Branch Admin (see routes). Past sales keep their data (customer set to NULL).
const deleteCustomer = handler(async (req, res) => {
  const customer = await loadCustomer(req);
  await query('DELETE FROM customers WHERE id = ?', [customer.id]);
  await logAction({ userId: req.user.id, branchId: req.user.branch_id, action: 'DELETE_CUSTOMER', tableName: 'customers', recordId: customer.id, ipAddress: req.ip });
  res.json({ success: true });
});

module.exports = { createCustomer, listCustomers, updateCustomer, deleteCustomer };
