// Small helpers shared by all controllers.

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Wrap an async controller so errors become clean JSON responses.
function handler(fn) {
  return async (req, res) => {
    try {
      await fn(req, res);
    } catch (err) {
      sendError(res, err);
    }
  };
}

function sendError(res, err) {
  if (res.headersSent) return;
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }
  // MySQL error codes -> friendly messages
  if (err && err.code === 'ER_ROW_IS_REFERENCED_2') {
    return res.status(409).json({ error: 'This record is in use by other records (sales, orders, stock, ...) and cannot be deleted.' });
  }
  if (err && err.code === 'ER_NO_REFERENCED_ROW_2') {
    return res.status(400).json({ error: 'A selected branch, medicine, supplier or customer does not exist.' });
  }
  if (err && err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ error: 'A record with the same unique value already exists.' });
  }
  console.error('Unhandled error:', err);
  return res.status(500).json({ error: 'Internal server error. Please try again.' });
}

function toId(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function positiveInt(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function str(value, max = 255) {
  if (value === undefined || value === null) return null;
  const s = String(value).trim();
  if (!s) return null;
  return s.slice(0, max);
}

// Branch used for writes: Super Admin picks it in the body, everyone else is locked to the JWT branch.
function writeBranch(req) {
  return req.user.role === 'SUPER_ADMIN' ? toId(req.body && req.body.branch_id) : toId(req.user.branch_id);
}

// Throws 403 if a non-Super-Admin touches a record from another branch.
function assertBranchAccess(req, recordBranchId) {
  if (req.user.role === 'SUPER_ADMIN') return;
  if (Number(req.user.branch_id) !== Number(recordBranchId)) {
    throw new HttpError(403, 'You can only access records of your own branch.');
  }
}

module.exports = { HttpError, handler, sendError, toId, positiveInt, str, writeBranch, assertBranchAccess };
