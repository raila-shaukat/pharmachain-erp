const express = require('express');
const router = express.Router();
const {
  requestTransfer, approveTransfer, rejectTransfer, updateTransfer, deleteTransfer, listTransfers,
} = require('../controllers/stockTransferController');
const authenticate = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');

router.use(authenticate);
router.get('/', listTransfers);
router.post('/', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), requestTransfer);
router.put('/:id', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), updateTransfer);
router.post('/:id/approve', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), approveTransfer);
router.post('/:id/reject', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), rejectTransfer);
router.delete('/:id', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), deleteTransfer);

module.exports = router;
