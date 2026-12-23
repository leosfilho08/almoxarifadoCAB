const express = require('express');
const router = express.Router();
const patrimonyController = require('../controllers/patrimonyController');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');
const multer = require('multer');
const upload = multer({ storage: multer.memoryStorage() });
const uploadFoto = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 2 } });

// Todas as rotas de patrimônio exigem autenticação
router.use(authenticateToken);

// Alunos/Operadores podem ver patrimônios, mas apenas Admin pode gerenciar (simplificando para foco no CRUD)
router.get('/mine', patrimonyController.mine);   // antes de /:id
router.get('/', patrimonyController.getAll);
router.post('/labels-printed', requirePermission(PERMISSIONS.LABEL_PRINT), patrimonyController.markLabelsPrinted);
router.get('/:id/history', patrimonyController.history);
router.get('/:id', patrimonyController.getById);

// Apenas Admin pode criar, importar, atualizar ou remover patrimônios
router.post('/import', requirePermission(PERMISSIONS.PATRIMONY_WRITE), upload.single('file'), patrimonyController.importCSV);
router.post('/', requirePermission(PERMISSIONS.PATRIMONY_WRITE), patrimonyController.create);
router.post('/:id/photo', requirePermission(PERMISSIONS.PATRIMONY_WRITE), uploadFoto.fields([{ name: 'photo', maxCount: 1 }, { name: 'thumb', maxCount: 1 }]), patrimonyController.uploadPhoto);
router.delete('/:id/photo', requirePermission(PERMISSIONS.PATRIMONY_WRITE), patrimonyController.removePhoto);
router.put('/:id', requirePermission(PERMISSIONS.PATRIMONY_WRITE), patrimonyController.update);
router.delete('/:id', requirePermission(PERMISSIONS.PATRIMONY_WRITE), patrimonyController.remove);

module.exports = router;
