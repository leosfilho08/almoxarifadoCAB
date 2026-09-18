const express = require('express');
const reportController = require('../controllers/reportController');
const { authenticateAdmin } = require('../middleware/auth');

const router = express.Router();
router.use(authenticateAdmin);

router.get('/stock-movement', reportController.stockMovement);
router.get('/summary', reportController.summary);

module.exports = router;
