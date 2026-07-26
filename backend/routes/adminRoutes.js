const express = require('express');
const { exportData, importData } = require('../controllers/adminController');
const { authenticateAdmin } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { importDataSchema } = require('../validators/adminValidator');

const router = express.Router();

router.use(authenticateAdmin);

router.get('/export', exportData);
router.post('/import', validate(importDataSchema), importData);

module.exports = router;
