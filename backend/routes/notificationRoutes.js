const express = require('express');
const { authenticateToken } = require('../middleware/auth');
const { listarNotificacoes } = require('../utils/notifications');

const router = express.Router();

/** GET /notifications — o que é relevante para o usuário logado, calculado na hora. */
router.get('/', authenticateToken, async (req, res, next) => {
    try { res.json(await listarNotificacoes(req.user)); } catch (e) { next(e); }
});

module.exports = router;
