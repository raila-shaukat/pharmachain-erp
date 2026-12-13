const express = require('express');
const router = express.Router();
const c = require('../controllers/moduleController');
const authenticate = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');

router.use(authenticate);
router.get('/', c.listModules);                                   // sidebar: modules this role may open
router.post('/', requireRole('SUPER_ADMIN'), c.createModule);     // only Super Admin designs modules
router.get('/:id', c.getModule);
router.put('/:id', requireRole('SUPER_ADMIN'), c.updateModule);
router.delete('/:id', requireRole('SUPER_ADMIN'), c.deleteModule);

router.get('/:id/records/export', c.exportRecords);
router.get('/:id/records', c.listRecords);
router.post('/:id/records', c.createRecord);
router.put('/:id/records/:rid', c.updateRecord);
router.delete('/:id/records/:rid', c.deleteRecord);

module.exports = router;
