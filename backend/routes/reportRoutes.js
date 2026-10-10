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
            detalhamento: req.query.breakdown === 'month' ? 'month' : 'period' }));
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

// Lista de compras sugerida (ponto de reposição + consumo médio)
router.get('/purchase-suggestion', async (req, res, next) => {
    try {
        const { sugerirCompras } = require('../utils/purchaseSuggestion');
        res.json(await sugerirCompras({
            diasCobertura: Math.min(365, Math.max(1, Number(req.query.dias) || 30)),
            janelaDias: Math.min(365, Math.max(7, Number(req.query.janela) || 90)),
            limiteGeral: Math.max(0, Number(req.query.limite) || 20),
            incluirTodos: req.query.todos === '1',
        }));
    } catch (e) { next(e); }
});

module.exports = router;
