const express = require('express');
const router = express.Router();
const { createSale, listSales, deleteSale } = require('../controllers/salesController');
const authenticate = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');

router.use(authenticate);
router.get('/', listSales);
router.post('/', createSale);
router.delete('/:id', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), deleteSale);

module.exports = router;
