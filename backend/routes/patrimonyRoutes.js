const express = require('express');
const router = express.Router();
const patrimonyController = require('../controllers/patrimonyController');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');
const multer = require('multer');
const upload = multer({ storage: multer.memoryStorage() });

// Todas as rotas de patrimônio exigem autenticação
router.use(authenticateToken);

// Alunos/Operadores podem ver patrimônios, mas apenas Admin pode gerenciar (simplificando para foco no CRUD)
router.get('/', patrimonyController.getAll);
router.get('/:id', patrimonyController.getById);

// Apenas Admin pode criar, importar, atualizar ou remover patrimônios
router.post('/import', requirePermission(PERMISSIONS.PATRIMONY_WRITE), upload.single('file'), patrimonyController.importCSV);
router.post('/', requirePermission(PERMISSIONS.PATRIMONY_WRITE), patrimonyController.create);
router.put('/:id', requirePermission(PERMISSIONS.PATRIMONY_WRITE), patrimonyController.update);
router.delete('/:id', requirePermission(PERMISSIONS.PATRIMONY_WRITE), patrimonyController.remove);

module.exports = router;
