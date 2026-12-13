const { query } = require('../config/db');
const { hashPassword, comparePassword } = require('../utils/hash');
const { signToken } = require('../utils/jwt');
const { logAction } = require('../utils/auditLogger');
const { handler, HttpError, toId } = require('../utils/http');

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function checkPassword(password) {
  const bytes = typeof password === 'string' ? Buffer.byteLength(password, 'utf8') : 0;
  if (bytes < 8 || bytes > 72) throw new HttpError(400, 'Password must be between 8 and 72 characters');
}

// Super Admin creates Branch Admins (and branches, via branchController).
// Branch Admin creates Users for their OWN branch only (requirement 2.2).
const register = handler(async (req, res) => {
  const { name, email, password, role } = req.body;
  if (!name || !email || typeof password !== 'string' || !role) {
    throw new HttpError(400, 'name, email, password, role are required');
  }
  if (!EMAIL_RE.test(String(email).trim())) throw new HttpError(400, 'Please enter a valid email address');
  checkPassword(password);
  if (!['BRANCH_ADMIN', 'USER'].includes(role)) {
    throw new HttpError(400, 'Only BRANCH_ADMIN and USER accounts can be registered');
  }
  if (req.user.role === 'SUPER_ADMIN' && role !== 'BRANCH_ADMIN') {
    throw new HttpError(403, 'Super Admin can create Branch Admin accounts only');
  }
  if (req.user.role === 'BRANCH_ADMIN') {
    if (role !== 'USER') throw new HttpError(403, 'Branch Admin can only create USER accounts');
    if (req.body.branch_id && Number(req.body.branch_id) !== Number(req.user.branch_id)) {
      throw new HttpError(403, 'Cannot create users for another branch');
    }
  }
  const finalBranchId = req.user.role === 'BRANCH_ADMIN' ? toId(req.user.branch_id) : toId(req.body.branch_id);
  if (!finalBranchId) throw new HttpError(400, 'branch_id is required');
  const branch = await query('SELECT id FROM branches WHERE id = ?', [finalBranchId]);
  if (!branch.length) throw new HttpError(400, 'Selected branch does not exist');

  const cleanEmail = String(email).trim().toLowerCase();
  const exists = await query('SELECT id FROM users WHERE email = ?', [cleanEmail]);
  if (exists.length) throw new HttpError(409, 'An account with this email already exists');

  const hashed = await hashPassword(password);
  const result = await query(
    `INSERT INTO users (name, email, password_hash, role, branch_id) VALUES (?, ?, ?, ?, ?)`,
    [String(name).trim().slice(0, 100), cleanEmail, hashed, role, finalBranchId]
  );
  await logAction({
    userId: req.user.id, branchId: req.user.branch_id, action: 'CREATE_USER',
    tableName: 'users', recordId: result.insertId, details: `${role} ${cleanEmail}`, ipAddress: req.ip,
  });
  res.status(201).json({ success: true, id: result.insertId });
});

const login = handler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || typeof password !== 'string') {
    throw new HttpError(400, 'email and password are required');
  }
  const rows = await query(
    `SELECT id, name, email, password_hash, role, branch_id, is_active, failed_attempts, locked_until
     FROM users WHERE email = ?`,
    [String(email).trim().toLowerCase()]
  );
  if (rows.length === 0) {
    await logAction({ action: 'LOGIN_FAILED', details: 'unknown email', ipAddress: req.ip });
    throw new HttpError(401, 'Invalid credentials');
  }
  const user = rows[0];
  if (!user.password_hash || typeof user.password_hash !== 'string') {
    console.error('Login blocked: password_hash is missing or invalid for selected user');
    throw new HttpError(500, 'Account credentials are not configured correctly');
  }
  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    throw new HttpError(423, 'Account locked due to too many failed attempts. Try again later.');
  }
  const match = await comparePassword(password, user.password_hash);
  if (!match) {
    const newAttempts = (user.failed_attempts || 0) + 1;
    const lockUntil = newAttempts >= MAX_ATTEMPTS ? new Date(Date.now() + LOCK_MINUTES * 60000) : null;
    await query('UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?', [newAttempts, lockUntil, user.id]);
    await logAction({ userId: user.id, branchId: user.branch_id, action: 'LOGIN_FAILED', ipAddress: req.ip });
    throw new HttpError(401, 'Invalid credentials');
  }
  if (!user.is_active) {
    throw new HttpError(403, 'This account has been deactivated. Please contact your administrator.');
  }
  await query('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?', [user.id]);
  const token = signToken({ id: user.id, role: user.role, branch_id: user.branch_id });
  await logAction({ userId: user.id, branchId: user.branch_id, action: 'LOGIN_SUCCESS', ipAddress: req.ip });
  res.json({
    success: true, token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role, branch_id: user.branch_id },
  });
});

const me = handler(async (req, res) => {
  const rows = await query(
    `SELECT u.id, u.name, u.email, u.role, u.branch_id, b.name AS branch_name
     FROM users u LEFT JOIN branches b ON b.id = u.branch_id WHERE u.id = ?`,
    [req.user.id]
  );
  if (!rows.length) throw new HttpError(404, 'User not found');
  res.json({ success: true, user: rows[0] });
});

// Any signed-in user can change their OWN password.
const changePassword = handler(async (req, res) => {
  const { current_password, new_password } = req.body;
  if (typeof current_password !== 'string' || typeof new_password !== 'string') {
    throw new HttpError(400, 'current_password and new_password are required');
  }
  checkPassword(new_password);
  const rows = await query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
  if (!rows.length) throw new HttpError(404, 'User not found');
  if (!(await comparePassword(current_password, rows[0].password_hash))) {
    throw new HttpError(400, 'Current password is incorrect');
  }
  await query('UPDATE users SET password_hash = ? WHERE id = ?', [await hashPassword(new_password), req.user.id]);
  await logAction({ userId: req.user.id, branchId: req.user.branch_id, action: 'CHANGE_PASSWORD', tableName: 'users', recordId: req.user.id, ipAddress: req.ip });
  res.json({ success: true, message: 'Password changed successfully' });
});

module.exports = { register, login, me, changePassword };
