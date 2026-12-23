const express = require('express');
const ctrl = require('../controllers/patrimonyTermController');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');

const router = express.Router();
router.use(authenticateToken, requirePermission(PERMISSIONS.PATRIMONY_WRITE));

router.route('/').get(ctrl.list).post(ctrl.create);
router.get('/:id', ctrl.get);
router.post('/:id/sign', ctrl.sign);
router.post('/:id/close', ctrl.close);

module.exports = router;
