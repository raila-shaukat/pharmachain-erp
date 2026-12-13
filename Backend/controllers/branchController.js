const { query } = require('../config/db');
const { logAction } = require('../utils/auditLogger');
const { handler, HttpError, toId, str } = require('../utils/http');

const { checkAnyPhone } = require('../utils/phone');

function readBranch(body, requireAll) {
  const name = str(body.name, 100);
  const city = str(body.city, 50);
  const checkedPhone = checkAnyPhone(body.phone);
  if (checkedPhone.error) throw new HttpError(400, checkedPhone.error);
  const phone = checkedPhone.value;
  if (requireAll && !name) throw new HttpError(400, 'Branch name is required');
  if (body.name !== undefined && !name) throw new HttpError(400, 'Branch name cannot be empty');
  return { name, city, phone };
}

const createBranch = handler(async (req, res) => {
  const { name, city, phone } = readBranch(req.body, true);
  const dup = await query('SELECT id FROM branches WHERE LOWER(name) = LOWER(?)', [name]);
  if (dup.length) throw new HttpError(409, 'A branch with this name already exists');
  const result = await query('INSERT INTO branches (name, city, phone) VALUES (?, ?, ?)', [name, city, phone]);
  await logAction({ userId: req.user.id, action: 'CREATE_BRANCH', tableName: 'branches', recordId: result.insertId, details: name, ipAddress: req.ip });
  res.status(201).json({ success: true, id: result.insertId });
});

const listBranches = handler(async (req, res) => {
  const rows = await query('SELECT id, name, city, phone, created_at FROM branches ORDER BY id');
  res.json({ success: true, branches: rows });
});

const updateBranch = handler(async (req, res) => {
  const id = toId(req.params.id);
  if (!id) throw new HttpError(400, 'Invalid branch id');
  const existing = await query('SELECT id FROM branches WHERE id = ?', [id]);
  if (!existing.length) throw new HttpError(404, 'Branch not found');
  const { name, city, phone } = readBranch(req.body, false);
  const sets = [];
  const params = [];
  if (name) {
    const dup = await query('SELECT id FROM branches WHERE LOWER(name) = LOWER(?) AND id <> ?', [name, id]);
    if (dup.length) throw new HttpError(409, 'Another branch already uses this name');
    sets.push('name = ?'); params.push(name);
  }
  if (req.body.city !== undefined) { sets.push('city = ?'); params.push(city); }
  if (req.body.phone !== undefined) { sets.push('phone = ?'); params.push(phone); }
  if (!sets.length) throw new HttpError(400, 'Nothing to update');
  await query(`UPDATE branches SET ${sets.join(', ')} WHERE id = ?`, [...params, id]);
  await logAction({ userId: req.user.id, action: 'UPDATE_BRANCH', tableName: 'branches', recordId: id, ipAddress: req.ip });
  res.json({ success: true });
});

const deleteBranch = handler(async (req, res) => {
  const id = toId(req.params.id);
  if (!id) throw new HttpError(400, 'Invalid branch id');
  const existing = await query('SELECT id, name FROM branches WHERE id = ?', [id]);
  if (!existing.length) throw new HttpError(404, 'Branch not found');
  try {
    await query('DELETE FROM branches WHERE id = ?', [id]);
  } catch (err) {
    if (err.code === 'ER_ROW_IS_REFERENCED_2') {
      throw new HttpError(409, 'This branch still has users, stock, sales or other records. Remove or move them first.');
    }
    throw err;
  }
  await logAction({ userId: req.user.id, action: 'DELETE_BRANCH', tableName: 'branches', recordId: id, details: existing[0].name, ipAddress: req.ip });
  res.json({ success: true });
});

module.exports = { createBranch, listBranches, updateBranch, deleteBranch };
