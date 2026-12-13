const express = require('express');
const router = express.Router();
const { createMedicine, listMedicines, updateMedicine, deleteMedicine } = require('../controllers/medicineController');
const authenticate = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');

router.use(authenticate);
router.get('/', listMedicines);
router.post('/', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), createMedicine);
router.put('/:id', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), updateMedicine);
router.delete('/:id', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), deleteMedicine);

module.exports = router;
