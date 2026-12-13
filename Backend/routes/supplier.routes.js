const express = require('express');
const router = express.Router();
const { createSupplier, listSuppliers, updateSupplier, deleteSupplier } = require('../controllers/supplierController');
const authenticate = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');

router.use(authenticate);
router.get('/', listSuppliers);
router.post('/', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), createSupplier);
router.put('/:id', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), updateSupplier);
router.delete('/:id', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), deleteSupplier);

module.exports = router;
