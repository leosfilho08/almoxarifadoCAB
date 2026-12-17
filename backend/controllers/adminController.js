const { parseBackupFiles, restoreCollections, exportAll, toEJSONString, COLLECTIONS, analisarBackup, verificarRestauracao } = require('../utils/backupRestore');
const { importPlanilha } = require('../utils/planilhaImport');
const { normalizeLegacyData } = require('../config/migrations');
const mongoose = require('mongoose');

/** GET /admin/export — backup completo (todas as coleções, formato Extended JSON). */
const exportData = async (req, res, next) => {
    try {
        const data = await exportAll();
        const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="gap_backup_${stamp}.json"`);
        res.send(toEJSONString(data));
    } catch (error) {
        next(error);
    }
};

/**
 * POST /admin/restore  (multipart: files[] + mode)
 * Aceita vários arquivos do MongoDB Compass (um por coleção) ou o backup do sistema.
 */
const restoreData = async (req, res, next) => {
    try {
        const files = (req.files || []).map((f) => ({ name: f.originalname, buffer: f.buffer }));
        if (!files.length) return res.status(400).json({ message: 'Nenhum arquivo enviado.' });
        const mode = req.body.mode === 'replace' ? 'replace' : 'merge';
        const { collections, ignored } = parseBackupFiles(files);
        const summary = await restoreCollections(collections, { mode });
        await normalizeLegacyData(); // completa campos que não existiam em versões anteriores
        const verificacao = await verificarRestauracao(collections, mode);
        res.json({ message: 'Restauração concluída.', mode, summary, ignored, verificacao });
    } catch (error) {
        next(error);
    }
};

/** POST /admin/restore/check — confere o backup SEM gravar nada (para decidir antes de restaurar). */
const checkRestore = async (req, res, next) => {
    try {
        const files = (req.files || []).map((f) => ({ name: f.originalname, buffer: f.buffer }));
        if (!files.length) return res.status(400).json({ message: 'Nenhum arquivo enviado.' });
        const { collections, ignored } = parseBackupFiles(files);
        res.json({ ...(await analisarBackup(collections)), ignored });
    } catch (error) { next(error); }
};

/** POST /admin/import — compatibilidade com a tela antiga (JSON no corpo, substitui tudo). */
const importData = async (req, res, next) => {
    try {
        const { collections } = parseBackupFiles([{ name: 'backup.json', text: JSON.stringify(req.body) }]);
        const summary = await restoreCollections(collections, { mode: 'replace' });
        await normalizeLegacyData();
        res.json({ message: 'Dados importados com sucesso.', summary });
    } catch (error) {
        next(error);
    }
};

/** GET /admin/db-status — contagem de documentos por coleção (ajuda a conferir a restauração). */
const dbStatus = async (req, res, next) => {
    try {
        const db = mongoose.connection.db;
        const counts = await Promise.all(Object.keys(COLLECTIONS).map(async (c) => ({
            collection: c, label: COLLECTIONS[c], count: await db.collection(c).estimatedDocumentCount(),
        })));
        res.json({ database: db.databaseName, host: mongoose.connection.host, counts });
    } catch (error) {
        next(error);
    }
};

/** POST /admin/import-planilha — importa os bens da planilha da Ficha Patrimonial. */
const importPlanilhaHandler = async (req, res, next) => {
    try {
        let rows;
        if (req.file) {
            const parsed = JSON.parse(req.file.buffer.toString('utf8'));
            rows = Array.isArray(parsed) ? parsed : parsed.DADOS;
            if (!Array.isArray(rows)) return res.status(400).json({ message: 'Arquivo inválido: esperado um array de bens.' });
        }
        const report = await importPlanilha(rows ? { rows } : {});
        res.json({ message: `Importação concluída: ${report.inserted} bens incluídos, ${report.completed} completados, ${report.skipped} já existentes.`, report });
    } catch (error) {
        next(error);
    }
};

module.exports = { exportData, importData, restoreData, checkRestore, dbStatus, importPlanilha: importPlanilhaHandler };
