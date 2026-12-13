const express = require('express');
const router = express.Router();
const { runReport } = require('../controllers/reportController');
const authenticate = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');

router.use(authenticate, requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'));
router.get('/:type', runReport);

module.exports = router;
