const express = require('express');
const c = require('../controllers/entryDraftController');
const { requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');

const router = express.Router();
router.use(requirePermission(PERMISSIONS.ENTRY_WRITE));   // quem lança notas vê e continua os rascunhos

router.route('/').get(c.getAll).post(c.create);
router.route('/:id').get(c.getById).put(c.update).delete(c.remove);

module.exports = router;
