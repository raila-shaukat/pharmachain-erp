const express = require('express');
const router = express.Router();
const { runBackup, getBackups, restore } = require('../controllers/backupController');
const authenticate = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');

router.use(authenticate, requireRole('SUPER_ADMIN'));
router.post('/run', runBackup);
router.get('/', getBackups);
router.post('/restore/:backupName', restore);

module.exports = router;
