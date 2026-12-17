const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const log = require('../utils/logger');

/**
 * POST /client-errors — o navegador avisa quando algo falha só no aparelho do usuário
 * (ex.: foto no celular). Vai para o log do servidor (backend/logs) com o modelo do aparelho,
 * o que permite descobrir a causa sem depender de o usuário descrever o erro.
 */
const corta = (v, n) => String(v ?? '').replace(/[\r\n\t]+/g, ' ').slice(0, n);
router.post('/', authenticateToken, (req, res) => {
    const b = req.body || {};
    log.warn(`[cliente] ${corta(b.onde, 40)} / ${corta(b.etapa, 40)} · usuário ${corta(req.user?.username, 40)} · ${corta(b.mensagem, 300)} · ${corta(b.detalhes, 300)} · aparelho: ${corta(req.headers['user-agent'], 220)}`);
    res.status(204).end();
});

module.exports = router;
