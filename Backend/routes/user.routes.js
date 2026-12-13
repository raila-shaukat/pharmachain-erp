const express = require('express');
const router = express.Router();
const { listUsers, updateUser, deleteUser } = require('../controllers/userController');
const authenticate = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');

router.use(authenticate, requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'));
router.get('/', listUsers);
router.put('/:id', updateUser);
router.delete('/:id', deleteUser);

module.exports = router;
