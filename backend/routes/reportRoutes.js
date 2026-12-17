const express = require('express');
const reportController = require('../controllers/reportController');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');

const router = express.Router();
router.use(requirePermission(PERMISSIONS.REPORT_READ));

router.get('/stock-movement', reportController.stockMovement);
router.get('/summary', reportController.summary);
router.get('/adjustments', reportController.adjustments);

// ── Motor único (cálculo no servidor) ─────────────────────────────────────
const motor = require('../utils/reportEngine');
const periodo = (req) => {
    const inicio = req.query.start ? new Date(req.query.start) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const fim = req.query.end ? new Date(req.query.end) : new Date();
    if (isNaN(inicio) || isNaN(fim) || inicio > fim) { const e = new Error('Período inválido.'); e.statusCode = 400; throw e; }
    return { inicio, fim };
};
const categoria = (req) => (/^[a-f0-9]{24}$/i.test(String(req.query.category || '')) ? String(req.query.category) : undefined);

router.get('/accounting', async (req, res, next) => {
    try {
        res.json(await motor.inventarioContabil({ ...periodo(req), categoryId: categoria(req),
            mostrar: ['stock', 'zero', 'moved', 'all'].includes(req.query.show) ? req.query.show : 'stock',
            detalhamento: req.query.breakdown === 'month' ? 'month' : 'period',
            notaFiscal: ['com', 'sem'].includes(req.query.invoice) ? req.query.invoice : 'all' }));
    } catch (e) { if (e.statusCode) return res.status(e.statusCode).json({ message: e.message }); next(e); }
});
router.get('/kardex', async (req, res, next) => {
    try {
        const productIds = String(req.query.products || '').split(',').filter((x) => /^[a-f0-9]{24}$/i.test(x)).slice(0, 200);
        if (!productIds.length && !categoria(req)) return res.status(400).json({ message: 'Escolha ao menos um produto ou uma categoria.' });
        res.json(await motor.kardex({ ...periodo(req), productIds, categoryId: categoria(req) }));
    } catch (e) { if (e.statusCode) return res.status(e.statusCode).json({ message: e.message }); next(e); }
});
router.get('/sector-consumption', async (req, res, next) => {
    try { res.json(await motor.consumoPorSetor({ ...periodo(req), categoryId: categoria(req) })); }
    catch (e) { if (e.statusCode) return res.status(e.statusCode).json({ message: e.message }); next(e); }
});

// Painel de indicadores (direção)
router.get('/indicators', async (req, res, next) => {
    try {
        const { indicadores } = require('../utils/indicators');
        const ref = req.query.ref ? new Date(`${req.query.ref}-15T12:00:00`) : new Date();
        res.json(await indicadores({ meses: Math.min(24, Math.max(3, Number(req.query.months) || 12)), referencia: isNaN(ref) ? new Date() : ref }));
    } catch (e) { next(e); }
});

// Patrimônio com análise e depreciação (somente com login)
router.get('/patrimony-analysis', async (req, res, next) => {
    try {
        const { analisarPatrimonio } = require('../utils/patrimonyAnalysis');
        res.json(await analisarPatrimonio({ mesesParado: Math.min(120, Math.max(1, Number(req.query.parado) || 24)) }));
    } catch (e) { next(e); }
});
router.get('/depreciation-rules', async (req, res, next) => {
    try { res.json(await require('../utils/patrimonyAnalysis').regrasEfetivas()); } catch (e) { next(e); }
});
router.put('/depreciation-rules', requirePermission(PERMISSIONS.PATRIMONY_WRITE), async (req, res, next) => {
    try {
        const DepreciationRule = require('../models/DepreciationRule');
        const regras = Array.isArray(req.body?.regras) ? req.body.regras : [];
        for (const r of regras) {
            const taxa = Number(r.annualRate); const residual = Number(r.residualPercent || 0);
            if (!r.classification || isNaN(taxa) || taxa < 0 || taxa > 100 || residual < 0 || residual > 100) continue;
            await DepreciationRule.updateOne({ classification: String(r.classification) }, { $set: { annualRate: taxa, residualPercent: residual } }, { upsert: true });
        }
        require('../utils/audit').registrarAuditoria(req, { acao: 'alterar', entidade: 'depreciação', descricao: `Atualizou ${regras.length} regra(s) de depreciação` });
        res.json(await require('../utils/patrimonyAnalysis').regrasEfetivas());
    } catch (e) { next(e); }
});

// Lista de compras sugerida (ponto de reposição + consumo médio)
router.get('/purchase-suggestion', async (req, res, next) => {
    try {
        const { sugerirCompras } = require('../utils/purchaseSuggestion');
        const [{ lerConfiguracoes }, Supplier] = [require('../utils/settings'), require('../models/Supplier')];
        const [cfg, locais] = await Promise.all([lerConfiguracoes(), Supplier.find({}).select('name tradeName address latitude longitude phone').lean()]);
        const r = await sugerirCompras({
            diasCobertura: Math.min(365, Math.max(1, Number(req.query.dias) || 30)),
            janelaDias: Math.min(365, Math.max(7, Number(req.query.janela) || 90)),
            limiteGeral: Math.max(0, Number(req.query.limite) || 0),
            prazoDias: Math.min(180, Math.max(1, Number(req.query.prazo) || 15)),
            incluirTodos: req.query.todos === '1',
        });
        // Roteiro de compras: de onde o comprador sai e onde fica cada loja
        r.origemCompras = cfg.origemCompras;
        r.locais = Object.fromEntries(locais.map((f) => [String(f._id), { address: f.address || '', latitude: f.latitude ?? null, longitude: f.longitude ?? null, phone: f.phone || '' }]));
        res.json(r);
    } catch (e) { next(e); }
});

module.exports = router;
