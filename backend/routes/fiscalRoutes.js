const express = require('express');
const multer = require('multer');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');
const NotaFiscal = require('../models/NotaFiscal');
const certificadoFiscal = require('../utils/certificadoFiscal');
const notas = require('../utils/notasFiscais');
const toClient = require('../utils/toClient');
const { registrarAuditoria } = require('../utils/audit');
const { analisarXml } = require('../controllers/xmlImportController');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 256 * 1024, files: 1 } });
router.use(authenticateToken);

const lerNota = async (id) => {
    if (!/^[a-f0-9]{24}$/i.test(String(id))) throw Object.assign(new Error('Nota não encontrada.'), { status: 404 });
    const n = await NotaFiscal.findById(id);
    if (!n) throw Object.assign(new Error('Nota não encontrada.'), { status: 404 });
    return n;
};
const resposta = (e, res, next) => (e.status ? res.status(e.status).json({ message: e.message }) : next(e));
const listaPublica = (n) => { const o = toClient(n.toObject ? n.toObject() : n); delete o.xml; o.temXml = n.situacao === 'completa'; return o; };

// ---- Estado e configuração (administrador)
router.get('/status', requirePermission(PERMISSIONS.ENTRY_WRITE), async (req, res, next) => {
    try {
        const cfg = await notas.obterConfig();
        const cert = certificadoFiscal.carregar();
        const [novas, semXml] = await Promise.all([NotaFiscal.countDocuments({ status: 'Nova' }), NotaFiscal.countDocuments({ status: 'Nova', situacao: 'resumo' })]);
        res.json({
            certificado: cert ? { instalado: true, cnpj: cert.cnpj, nome: cert.nome, validade: cert.validade } : { instalado: certificadoFiscal.instalado(), problema: certificadoFiscal.instalado() ? 'Não foi possível abrir o certificado guardado. Instale-o de novo.' : '' },
            config: { ativo: cfg.ativo, ambiente: cfg.ambiente, cUF: cfg.cUF, cienciaAutomatica: cfg.cienciaAutomatica, tlsSemVerificar: !!cfg.tlsSemVerificar },
            ultimaConsultaEm: cfg.ultimaConsultaEm, proximaConsultaEm: cfg.proximaConsultaEm, ultimoErro: cfg.ultimoErro,
            novas, semXml,
        });
    } catch (e) { next(e); }
});

router.put('/config', requirePermission(PERMISSIONS.BACKUP_MANAGE), async (req, res, next) => {
    try {
        const cfg = await notas.obterConfig(); const b = req.body || {};
        if ('ativo' in b) cfg.ativo = !!b.ativo;
        if ('cienciaAutomatica' in b) cfg.cienciaAutomatica = !!b.cienciaAutomatica;
        if ('tlsSemVerificar' in b) cfg.tlsSemVerificar = !!b.tlsSemVerificar;
        if ('ambiente' in b) { if (!['producao', 'homologacao'].includes(b.ambiente)) return res.status(400).json({ message: 'Ambiente inválido.' }); if (cfg.ambiente !== b.ambiente) { cfg.ambiente = b.ambiente; cfg.ultNSU = '000000000000000'; cfg.proximaConsultaEm = undefined; } }
        if ('cUF' in b) { const uf = Number(b.cUF); if (!Number.isInteger(uf) || uf < 11 || uf > 53) return res.status(400).json({ message: 'UF inválida.' }); cfg.cUF = uf; }
        await cfg.save();
        registrarAuditoria(req, { acao: 'editar', entidade: 'configuração', descricao: 'Alterou a configuração da ligação com a Receita (notas fiscais)' });
        res.json({ ok: true });
    } catch (e) { next(e); }
});

router.post('/certificado', requirePermission(PERMISSIONS.BACKUP_MANAGE), upload.single('file'), async (req, res, next) => {
    try {
        if (!req.file) return res.status(400).json({ message: 'Escolha o arquivo do certificado (.pfx ou .p12).' });
        const info = certificadoFiscal.instalar(req.file.buffer, req.body?.senha);
        const cfg = await notas.obterConfig();
        Object.assign(cfg, { certCnpj: info.cnpj, certNome: info.nome, certValidade: info.validade, proximaConsultaEm: undefined, ultimoErro: '' });
        await cfg.save();
        registrarAuditoria(req, { acao: 'criar', entidade: 'certificado', descricao: `Instalou o certificado digital da escola (CNPJ ${info.cnpj}, válido até ${info.validade.toLocaleDateString('pt-BR')})` });
        res.json({ ok: true, certificado: info });
    } catch (e) { resposta(e, res, next); }
});
router.delete('/certificado', requirePermission(PERMISSIONS.BACKUP_MANAGE), async (req, res, next) => {
    try { certificadoFiscal.remover(); registrarAuditoria(req, { acao: 'excluir', entidade: 'certificado', descricao: 'Removeu o certificado digital da escola' }); res.json({ ok: true }); } catch (e) { next(e); }
});

// ---- Notas
router.post('/sincronizar', requirePermission(PERMISSIONS.ENTRY_WRITE), async (req, res, next) => {
    try { res.json(await notas.sincronizar()); } catch (e) { resposta(e, res, next); }
});
router.post('/buscar-chave', requirePermission(PERMISSIONS.ENTRY_WRITE), async (req, res, next) => {
    try { const n = await notas.buscarPorChave(req.body?.key); res.json(listaPublica(n)); } catch (e) { resposta(e, res, next); }
});
router.get('/notas', requirePermission(PERMISSIONS.ENTRY_WRITE), async (req, res, next) => {
    try {
        const filtro = {};
        if (req.query.status && ['Nova', 'Lançada', 'Ignorada', 'Cancelada'].includes(req.query.status)) filtro.status = req.query.status;
        const lista = await NotaFiscal.find(filtro).select('-xml').sort({ emitidaEm: -1, createdAt: -1 }).limit(5000).lean();
        res.json(lista.map((n) => ({ ...toClient(n), temXml: n.situacao === 'completa' })));
    } catch (e) { next(e); }
});
router.get('/notas/:id/xml', requirePermission(PERMISSIONS.ENTRY_WRITE), async (req, res, next) => {
    try {
        const n = await lerNota(req.params.id);
        if (n.situacao !== 'completa' || !n.xml) return res.status(409).json({ message: 'O XML completo ainda não foi liberado pela Receita para esta nota.' });
        res.set({ 'Content-Type': 'application/xml; charset=utf-8', 'Content-Disposition': `attachment; filename="NFe${n.chave}.xml"` }).send(n.xml);
    } catch (e) { resposta(e, res, next); }
});
router.post('/notas/:id/analisar', requirePermission(PERMISSIONS.ENTRY_WRITE), async (req, res, next) => {
    try {
        const n = await lerNota(req.params.id);
        if (n.situacao !== 'completa' || !n.xml) return res.status(409).json({ message: 'O XML completo ainda não foi liberado. Use "Liberar XML" e tente de novo.' });
        res.json(await analisarXml(n.xml));
    } catch (e) { resposta(e, res, next); }
});
// Pedir o XML completo de uma nota que ainda é só resumo (registra a ciência da operação)
router.post('/notas/:id/liberar', requirePermission(PERMISSIONS.ENTRY_WRITE), async (req, res, next) => {
    try { const n = await lerNota(req.params.id); res.json(listaPublica(await notas.buscarPorChave(n.chave))); } catch (e) { resposta(e, res, next); }
});
// Dados completos da nota para o espelho impresso
router.get('/notas/:id/espelho', requirePermission(PERMISSIONS.ENTRY_WRITE), async (req, res, next) => {
    try {
        const n = await lerNota(req.params.id);
        if (n.situacao !== 'completa') return res.status(409).json({ message: 'O XML completo ainda não foi liberado.' });
        res.json({ chave: n.chave, xml: n.xml });
    } catch (e) { resposta(e, res, next); }
});
// Ignorar (ou devolver à fila) várias notas de uma vez; notas já lançadas ou canceladas não mudam
router.patch('/notas', requirePermission(PERMISSIONS.ENTRY_WRITE), async (req, res, next) => {
    try {
        const { ids, status } = req.body || {};
        if (!['Ignorada', 'Nova'].includes(status)) return res.status(400).json({ message: 'Situação inválida.' });
        if (!Array.isArray(ids) || !ids.length || ids.length > 1000 || !ids.every((i) => /^[a-f0-9]{24}$/i.test(String(i)))) return res.status(400).json({ message: 'Escolha de 1 a 1000 notas.' });
        const origem = status === 'Ignorada' ? 'Nova' : 'Ignorada';
        const r = await NotaFiscal.updateMany({ _id: { $in: ids }, status: origem }, { $set: { status } });
        registrarAuditoria(req, { acao: 'editar', entidade: 'nota fiscal', descricao: `${status === 'Ignorada' ? 'Ignorou' : 'Devolveu à fila'} ${r.modifiedCount ?? r.nModified ?? 0} nota(s) da Receita` });
        res.json({ alteradas: r.modifiedCount ?? r.nModified ?? 0 });
    } catch (e) { next(e); }
});
router.patch('/notas/:id', requirePermission(PERMISSIONS.ENTRY_WRITE), async (req, res, next) => {
    try {
        const n = await lerNota(req.params.id);
        const novo = req.body?.status;
        if (!['Ignorada', 'Nova'].includes(novo)) return res.status(400).json({ message: 'Situação inválida.' });
        if (n.status === 'Lançada') return res.status(409).json({ message: 'Esta nota já deu entrada no estoque.' });
        n.status = novo; await n.save();
        res.json(listaPublica(n));
    } catch (e) { resposta(e, res, next); }
});

module.exports = router;
