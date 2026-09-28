const express = require('express');
const multer = require('multer');
const { exportData, importData, restoreData, dbStatus, importPlanilha } = require('../controllers/adminController');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 500 * 1024 * 1024, files: 30 } });
const router = express.Router();

router.use(requirePermission(PERMISSIONS.BACKUP_MANAGE));

router.get('/export', exportData);
router.get('/db-status', dbStatus);
router.post('/import', importData);                              // legado (JSON no corpo)
router.post('/restore', upload.array('files', 30), restoreData);  // Compass / backup do sistema
router.post('/import-planilha', upload.single('file'), importPlanilha);

module.exports = router;
