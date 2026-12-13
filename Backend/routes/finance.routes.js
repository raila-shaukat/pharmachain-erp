const express = require('express');
const router = express.Router();
const {
  createFinanceRecord, listFinanceRecords, financeSummary, updateFinanceRecord, deleteFinanceRecord,
} = require('../controllers/financeController');
const authenticate = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');

router.use(authenticate);
router.get('/', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), listFinanceRecords);
router.get('/summary', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), financeSummary);
router.post('/', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), createFinanceRecord);
router.put('/:id', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), updateFinanceRecord);
router.delete('/:id', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), deleteFinanceRecord);

module.exports = router;
