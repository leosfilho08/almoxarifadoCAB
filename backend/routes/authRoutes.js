const express = require('express');
const { login, getMe, changePassword } = require('../controllers/authController');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { loginSchema } = require('../validators/authValidator');

const router = express.Router();

router.post('/login', validate(loginSchema), login);
router.get('/me', authenticateToken, getMe);
router.post('/change-password', authenticateToken, changePassword);

module.exports = router;
