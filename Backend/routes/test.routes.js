const express = require('express');
const router = express.Router();
const { query } = require('../config/db');

// Quick sanity check: confirms the app can reach MySQL (no table names are exposed).
router.get('/test-db', async (req, res) => {
  try {
    await query('SELECT 1');
    res.json({ success: true, message: 'MySQL connected' });
  } catch (err) {
    console.error('test-db failed:', err.message);
    res.status(500).json({ success: false, error: 'Cannot query MySQL. Check your .env settings.' });
  }
});

module.exports = router;
