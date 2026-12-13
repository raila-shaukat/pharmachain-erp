const { verifyToken } = require('../utils/jwt');
const { query } = require('../config/db');

// Verifies the JWT, then re-reads the user from the database so that a deleted,
// deactivated or re-assigned user loses access immediately (not after 8 hours).
async function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  }
  let decoded;
  try {
    decoded = verifyToken(header.split(' ')[1]);
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
  try {
    const rows = await query('SELECT id, role, branch_id, is_active FROM users WHERE id = ?', [decoded.id]);
    if (!rows.length || !rows[0].is_active) {
      return res.status(401).json({ error: 'Account no longer exists or is deactivated' });
    }
    req.user = { id: rows[0].id, role: rows[0].role, branch_id: rows[0].branch_id }; // always fresh from DB
    next();
  } catch (err) {
    console.error('Auth lookup failed:', err.message);
    return res.status(500).json({ error: 'Internal server error. Please try again.' });
  }
}

module.exports = authenticate;
