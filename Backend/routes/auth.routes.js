const express = require('express');
const router = express.Router();
const { register, login, me, changePassword } = require('../controllers/authController');
const authenticate = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const loginLimiter = require('../middleware/loginLimiter');

router.post('/login', loginLimiter, login);
router.post('/register', authenticate, requireRole('SUPER_ADMIN', 'BRANCH_ADMIN'), register);
router.get('/me', authenticate, me);
router.post('/change-password', authenticate, changePassword);

module.exports = router;
