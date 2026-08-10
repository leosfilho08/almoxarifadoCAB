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

// Admin e Operador podem ver e gerenciar patrimônios. O controller restringe
// Operador ao seu próprio setor (patrimonySector do usuário) em create/update/remove.
router.get('/', patrimonyController.getAll);
router.get('/:id', patrimonyController.getById);

router.post('/', validate(patrimonySchema), patrimonyController.create);
router.put('/:id', validate(patrimonySchema), patrimonyController.update);
router.delete('/:id', patrimonyController.remove);

// Importação CSV em massa continua exclusiva de Admin.
router.post('/import', authenticateAdmin, upload.single('file'), patrimonyController.importCSV);

module.exports = router;
