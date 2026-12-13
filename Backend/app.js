const express = require('express');
const helmet = require('helmet');
const cron = require('node-cron');
require('dotenv').config();

const { initPool, closePool } = require('./config/db');
const { performBackup } = require('./backup/backupService');

const app = express();
app.use(express.json({ limit: '100kb' }));
app.use(helmet());

app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/branches', require('./routes/branch.routes'));
app.use('/api/users', require('./routes/user.routes'));
app.use('/api/medicines', require('./routes/medicine.routes'));
app.use('/api/suppliers', require('./routes/supplier.routes'));
app.use('/api/customers', require('./routes/customer.routes'));
app.use('/api/stock', require('./routes/stock.routes'));
app.use('/api/purchase-orders', require('./routes/purchaseOrder.routes'));
app.use('/api/sales', require('./routes/sales.routes'));
app.use('/api/stock-transfers', require('./routes/stockTransfer.routes'));
app.use('/api/finance', require('./routes/finance.routes'));
app.use('/api/audit-logs', require('./routes/auditLog.routes'));
app.use('/api/reports', require('./routes/report.routes'));
app.use('/api/modules', require('./routes/module.routes'));
app.use('/api/backup', require('./routes/backup.routes'));
app.use('/api', require('./routes/test.routes'));

app.get('/', (req, res) => {
  res.json({ message: 'Pharmacy Chain Management System API running' });
});

// Unknown API route -> JSON 404 instead of an HTML page.
app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found' }));

// Malformed JSON bodies etc.
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Request body is not valid JSON' });
  if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'Request body is too large' });
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 3000;

if (require.main === module) {
  initPool()
    .then(() => {
      app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
      // Automatic daily backup at 2 AM (requirement 2.4), on top of the
      // manual "Backup Now" endpoint at POST /api/backup/run.
      cron.schedule('0 2 * * *', async () => {
        try {
          const result = await performBackup(null);
          console.log('Scheduled backup completed:', result.location);
        } catch (err) {
          console.error('Scheduled backup failed:', err.message);
        }
      });
    })
    .catch((err) => {
      console.error('Failed to start server:', err.message);
      console.error('Is MySQL running and did you run "npm run db:init"? Check DB_* values in .env');
      process.exit(1);
    });

  process.on('SIGINT', async () => {
    await closePool();
    process.exit(0);
  });
}

module.exports = app;
