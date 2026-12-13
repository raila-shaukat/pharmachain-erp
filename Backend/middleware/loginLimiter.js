const rateLimit = require('express-rate-limit');

// Extra network-level throttle on top of the account-level lockout in authController.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { error: 'Too many login attempts from this network. Try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

module.exports = loginLimiter;
