const express = require('express');
const { exportData, importData } = require('../controllers/adminController');
const { authenticateAdmin } = require('../middleware/auth');

const router = express.Router();

router.use(authenticateAdmin);

router.get('/export', exportData);
router.post('/import', importData);

module.exports = router;
