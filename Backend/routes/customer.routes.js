const express = require('express');
const router = express.Router();
const { createCustomer, listCustomers, updateCustomer, deleteCustomer } = require('../controllers/customerController');
const authenticate = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');

router.use(authenticate);
router.get('/', listCustomers);
router.post('/', createCustomer);
router.put('/:id', updateCustomer);
router.delete('/:id', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), deleteCustomer);

module.exports = router;
