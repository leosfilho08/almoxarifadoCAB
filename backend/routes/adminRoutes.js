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

// Backup automático: situação e execução imediata
const autoBackup = require('../utils/autoBackup');
router.get('/backup-status', (req, res) => res.json(autoBackup.situacao()));
router.post('/backup-now', async (req, res, next) => {
    try { res.json(await autoBackup.executarBackup(`manual (${req.user?.username || 'admin'})`)); } catch (e) { next(e); }
});

// Relatório mensal por e-mail: situação e envio de teste
router.get('/email-status', (req, res) => res.json(require('../utils/monthlyEmail').situacaoEmail()));
router.post('/email-test', async (req, res) => {
    try {
        const para = String(req.body?.para || '').trim();
        if (para && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(para)) return res.status(400).json({ message: 'E-mail de destino inválido.' });
        res.json(await require('../utils/monthlyEmail').enviarResumo({ para: para || undefined }));
    } catch (e) { res.status(e.statusCode || 502).json({ message: `Não foi possível enviar: ${e.message}` }); }
});

// Trilha de auditoria (consulta)
router.get('/audit', async (req, res, next) => {
    try {
        const AuditLog = require('../models/AuditLog');
        const filtro = {};
        if (req.query.entidade) filtro.entidade = String(req.query.entidade);
        if (req.query.acao) filtro.acao = String(req.query.acao);
        if (req.query.q) filtro.descricao = { $regex: String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
        const limite = Math.min(500, Number(req.query.limit) || 200);
        const docs = await AuditLog.find(filtro).sort({ quando: -1 }).limit(limite).lean();
        res.json(docs.map((d) => ({ ...d, id: String(d._id) })));
    } catch (e) { next(e); }
});

module.exports = router;
