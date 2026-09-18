const express = require('express');
const router = express.Router();
const patrimonyController = require('../controllers/patrimonyController');
const { authenticateToken, authenticateAdmin } = require('../middleware/auth');
const multer = require('multer');
const upload = multer({ storage: multer.memoryStorage() });

// Todas as rotas de patrimônio exigem autenticação
router.use(authenticateToken);

// Alunos/Operadores podem ver patrimônios, mas apenas Admin pode gerenciar (simplificando para foco no CRUD)
router.get('/', patrimonyController.getAll);
router.get('/:id', patrimonyController.getById);

// Apenas Admin pode criar, importar, atualizar ou remover patrimônios
router.post('/import', authenticateAdmin, upload.single('file'), patrimonyController.importCSV);
router.post('/', authenticateAdmin, patrimonyController.create);
router.put('/:id', authenticateAdmin, patrimonyController.update);
router.delete('/:id', authenticateAdmin, patrimonyController.remove);

module.exports = router;
