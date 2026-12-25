const express = require('express');
const multer = require('multer');
const { exportData, importData, restoreData, checkRestore, dbStatus, importPlanilha } = require('../controllers/adminController');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 500 * 1024 * 1024, files: 30 } });
const router = express.Router();

router.use(requirePermission(PERMISSIONS.BACKUP_MANAGE));

router.get('/export', exportData);
router.get('/db-status', dbStatus);
router.post('/import', importData);                              // legado (JSON no corpo)
router.post('/restore/check', upload.array('files', 30), checkRestore); // só confere, não grava
router.post('/restore', upload.array('files', 30), restoreData);  // Compass / backup do sistema
router.post('/import-planilha', upload.single('file'), importPlanilha);

// Backup automático: situação e execução imediata
const autoBackup = require('../utils/autoBackup');
router.get('/backup-status', (req, res) => res.json(autoBackup.situacao()));
router.post('/backup-now', async (req, res, next) => {
    try { res.json(await autoBackup.executarBackup(`manual (${req.user?.username || 'admin'})`)); } catch (e) { next(e); }
});

// Configurações ajustáveis pela tela
router.get('/settings', async (req, res, next) => { try { res.json(await require('../utils/settings').lerConfiguracoes()); } catch (e) { next(e); } });
router.put('/settings', async (req, res, next) => {
    try {
        const r = await require('../utils/settings').gravarConfiguracoes(req.body || {});
        require('../utils/audit').registrarAuditoria(req, { acao: 'alterar', entidade: 'configuração', descricao: `Configurações: ${JSON.stringify(req.body)}` });
        res.json(r);
    } catch (e) { if (e.statusCode) return res.status(e.statusCode).json({ message: e.message }); next(e); }
});
router.post('/expire-reservations', async (req, res, next) => { try { res.json(await require('../utils/reservationExpiry').expirarReservas()); } catch (e) { next(e); } });

// Pasta de dados e fotos perdidas em atualizações antigas
router.get('/data-status', async (req, res, next) => {
    try {
        const { caminhos } = require('../config/dataDir');
        const { fotosFaltando } = require('../utils/photoRecovery');
        const f = await fotosFaltando();
        res.json({ pastaDeDados: caminhos.raiz, fotos: caminhos.fotos, backups: process.env.BACKUP_DIR, config: caminhos.config, totalComFoto: f.totalComFoto, arquivosFaltando: f.faltando.length });
    } catch (e) { next(e); }
});
router.post('/recover-photos', async (req, res, next) => {
    try {
        const extra = req.body?.pasta ? [String(req.body.pasta)] : [];
        const r = await require('../utils/photoRecovery').recuperarFotos({ pastasExtras: extra });
        require('../utils/audit').registrarAuditoria(req, { acao: 'recuperar_fotos', entidade: 'produto', descricao: `Recuperou ${r.recuperadas} de ${r.faltavam} arquivo(s) de foto` });
        res.json(r);
    } catch (e) { next(e); }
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

// Diagnóstico geral (só leitura), exclusivo do administrador
router.get('/diagnostico', async (req, res, next) => {
    try { res.json(await require('../utils/diagnostico').diagnosticar()); } catch (e) { next(e); }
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
