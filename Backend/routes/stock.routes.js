const express = require('express');
const router = express.Router();
const { listStock, addStock, updateStock, deleteStock } = require('../controllers/stockController');
const authenticate = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');

router.use(authenticate);
router.get('/', listStock);
router.post('/', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), addStock);
router.put('/:id', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), updateStock);
router.delete('/:id', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), deleteStock);

module.exports = router;
