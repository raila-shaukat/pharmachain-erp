const express = require('express');
const router = express.Router();
const { createBranch, listBranches, updateBranch, deleteBranch } = require('../controllers/branchController');
const authenticate = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');

router.use(authenticate);
router.get('/', requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), listBranches);
router.post('/', requireRole('SUPER_ADMIN'), createBranch);
router.put('/:id', requireRole('SUPER_ADMIN'), updateBranch);
router.delete('/:id', requireRole('SUPER_ADMIN'), deleteBranch);

module.exports = router;
