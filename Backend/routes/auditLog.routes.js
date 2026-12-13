const express = require('express');
const router = express.Router();
const { listLogs, exportLogs } = require('../controllers/auditLogController');
const authenticate = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');

router.use(authenticate, requireRole('SUPER_ADMIN'));
router.get('/', listLogs);
router.get('/export', exportLogs);
// Intentionally no PUT or DELETE route: logs must never be editable (requirement 2.5).

module.exports = router;
