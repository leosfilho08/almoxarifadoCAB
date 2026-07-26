const express = require('express');
const router = express.Router();
const patrimonyController = require('../controllers/patrimonyController');
const { authenticateToken, authenticateAdmin } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { patrimonySchema } = require('../validators/patrimonyValidator');
const multer = require('multer');
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
});

// Todas as rotas de patrimônio exigem autenticação
router.use(authenticateToken);

// Alunos/Operadores podem ver patrimônios, mas apenas Admin pode gerenciar (simplificando para foco no CRUD)
router.get('/', patrimonyController.getAll);
router.get('/:id', patrimonyController.getById);

// Apenas Admin pode criar, importar, atualizar ou remover patrimônios
router.post('/import', authenticateAdmin, upload.single('file'), patrimonyController.importCSV);
router.post('/', authenticateAdmin, validate(patrimonySchema), patrimonyController.create);
router.put('/:id', authenticateAdmin, validate(patrimonySchema), patrimonyController.update);
router.delete('/:id', authenticateAdmin, patrimonyController.remove);

module.exports = router;
