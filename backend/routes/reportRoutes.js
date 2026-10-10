const express = require('express');
const reportController = require('../controllers/reportController');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');

const router = express.Router();
router.use(requirePermission(PERMISSIONS.REPORT_READ));

router.get('/stock-movement', reportController.stockMovement);
router.get('/summary', reportController.summary);
router.get('/adjustments', reportController.adjustments);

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
