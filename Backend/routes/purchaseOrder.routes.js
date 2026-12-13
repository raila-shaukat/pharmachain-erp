const express = require('express');
const router = express.Router();
const {
  createPurchaseOrder, receivePurchaseOrder, listPurchaseOrders,
  updatePurchaseOrder, cancelPurchaseOrder, deletePurchaseOrder,
} = require('../controllers/purchaseOrderController');
const authenticate = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');

router.use(authenticate);
router.get('/', listPurchaseOrders);
router.post('/', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), createPurchaseOrder);
router.put('/:id', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), updatePurchaseOrder);
router.post('/:id/receive', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), receivePurchaseOrder);
router.post('/:id/cancel', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), cancelPurchaseOrder);
router.delete('/:id', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), deletePurchaseOrder);

module.exports = router;
