const { query } = require('../config/db');
const { hashPassword } = require('../utils/hash');
const { logAction } = require('../utils/auditLogger');
const { handler, HttpError, toId } = require('../utils/http');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const listUsers = handler(async (req, res) => {
  const isSuperAdmin = req.user.role === 'SUPER_ADMIN';
  const rows = await query(
    `SELECT u.id, u.name, u.email, u.role, u.branch_id, b.name AS branch_name,
            u.is_active, u.locked_until, u.created_at
     FROM users u LEFT JOIN branches b ON b.id = u.branch_id
     ${isSuperAdmin ? '' : 'WHERE u.branch_id = ?'} ORDER BY u.id`,
    isSuperAdmin ? [] : [req.user.branch_id]
  );
  res.json({ success: true, users: rows });
});

async function loadTarget(req) {
  const id = toId(req.params.id);
  if (!id) throw new HttpError(400, 'Invalid user id');
  const rows = await query('SELECT id, name, email, role, branch_id, is_active FROM users WHERE id = ?', [id]);
  if (!rows.length) throw new HttpError(404, 'User not found');
  const target = rows[0];
  if (req.user.role === 'BRANCH_ADMIN') {
    if (target.role !== 'USER' || Number(target.branch_id) !== Number(req.user.branch_id)) {
      throw new HttpError(403, 'Branch Admin can only manage USER accounts of their own branch');
    }
  }
  return target;
}

const updateUser = handler(async (req, res) => {
  const target = await loadTarget(req);
  const sets = [];
  const params = [];

  if (req.body.name !== undefined) {
    const name = String(req.body.name).trim();
    if (!name) throw new HttpError(400, 'Name cannot be empty');
    sets.push('name = ?'); params.push(name.slice(0, 100));
  }
  if (req.body.email !== undefined) {
    const email = String(req.body.email).trim().toLowerCase();
    if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Please enter a valid email address');
    const dup = await query('SELECT id FROM users WHERE email = ? AND id <> ?', [email, target.id]);
    if (dup.length) throw new HttpError(409, 'Another account already uses this email');
    sets.push('email = ?'); params.push(email);
  }
  if (req.body.password) {
    const pw = String(req.body.password);
    const bytes = Buffer.byteLength(pw, 'utf8');
    if (bytes < 8 || bytes > 72) throw new HttpError(400, 'Password must be between 8 and 72 characters');
    sets.push('password_hash = ?'); params.push(await hashPassword(pw));
  }
  // Only Super Admin may change role / branch.
  if (req.user.role === 'SUPER_ADMIN') {
    if (req.body.role !== undefined && req.body.role !== target.role) {
      if (target.role === 'SUPER_ADMIN') throw new HttpError(400, 'The Super Admin role cannot be changed');
      if (!['BRANCH_ADMIN', 'USER'].includes(req.body.role)) throw new HttpError(400, 'Role must be BRANCH_ADMIN or USER');
      sets.push('role = ?'); params.push(req.body.role);
    }
    if (req.body.branch_id !== undefined && target.role !== 'SUPER_ADMIN') {
      const branchId = toId(req.body.branch_id);
      if (!branchId) throw new HttpError(400, 'A valid branch is required');
      const b = await query('SELECT id FROM branches WHERE id = ?', [branchId]);
      if (!b.length) throw new HttpError(400, 'Selected branch does not exist');
      sets.push('branch_id = ?'); params.push(branchId);
    }
  }
  if (req.body.is_active !== undefined) {
    const active = req.body.is_active ? 1 : 0;
    if (target.id === req.user.id && !active) throw new HttpError(400, 'You cannot deactivate your own account');
    if (target.role === 'SUPER_ADMIN' && !active) throw new HttpError(400, 'The Super Admin account cannot be deactivated');
    sets.push('is_active = ?'); params.push(active);
    if (active) { sets.push('failed_attempts = 0'); sets.push('locked_until = NULL'); }
  }
  if (!sets.length) throw new HttpError(400, 'Nothing to update');

  await query(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, [...params, target.id]);
  await logAction({
    userId: req.user.id, branchId: req.user.branch_id, action: 'UPDATE_USER',
    tableName: 'users', recordId: target.id, details: `fields: ${sets.map((s) => s.split(' ')[0]).join(', ')}`, ipAddress: req.ip,
  });
  res.json({ success: true });
});

const deleteUser = handler(async (req, res) => {
  const target = await loadTarget(req);
  if (target.id === req.user.id) throw new HttpError(400, 'You cannot delete your own account');
  if (target.role === 'SUPER_ADMIN') throw new HttpError(400, 'The Super Admin account cannot be deleted');
  try {
    await query('DELETE FROM users WHERE id = ?', [target.id]);
  } catch (err) {
    if (err.code === 'ER_ROW_IS_REFERENCED_2') {
      throw new HttpError(409, 'This user already has sales / transfer history and cannot be deleted. Deactivate the account instead.');
    }
    throw err;
  }
  await logAction({
    userId: req.user.id, branchId: req.user.branch_id, action: 'DELETE_USER',
    tableName: 'users', recordId: target.id, details: target.email, ipAddress: req.ip,
  });
  res.json({ success: true });
});

module.exports = { listUsers, updateUser, deleteUser };
