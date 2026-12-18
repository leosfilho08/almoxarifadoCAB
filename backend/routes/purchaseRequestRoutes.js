const express = require('express');
const Joi = require('joi');
const c = require('../controllers/purchaseRequestController');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');
const validate = require('../middleware/validate');
const { STATUS } = require('../utils/fluxoCompra');

const objectId = () => Joi.string().hex().length(24);
const solicitacaoSchema = Joi.object({
    name: Joi.string().trim().min(3).max(160).required().messages({ 'string.min': 'Descreva o item com pelo menos 3 letras.' }),
    description: Joi.string().allow('').max(1000).optional(),
    quantity: Joi.number().positive().required(),
    unit: Joi.string().allow('').max(20).optional(),
    urgency: Joi.string().valid('Baixa', 'Normal', 'Urgente').optional(),
    category: Joi.string().valid('Uso/Consumo', 'Suprimentos', 'Bens').optional(),
    justification: Joi.string().allow('').max(1000).optional(),
    productId: objectId().allow('', null).optional(),
    sectorId: objectId().allow('', null).optional(),
    confirmarDiferente: Joi.boolean().optional(),
});
const statusSchema = Joi.object({
    status: Joi.string().valid(...STATUS).required(),
    note: Joi.string().allow('').max(500).optional(),
    // Dados da compra (ao marcar "Comprada", ou "Chegou" direto numa compra física)
    purchase: Joi.object({
        mode: Joi.string().valid('online', 'fisica').required(),
        expectedArrival: Joi.string().allow('', null).max(30).optional(),
        store: Joi.string().allow('').max(160).optional(),
        trackingCode: Joi.string().allow('').max(80).optional(),
        note: Joi.string().allow('').max(500).optional(),
    }).optional(),
});
const forecastSchema = Joi.object({
    expectedArrival: Joi.string().allow('', null).max(30).optional(),
    trackingCode: Joi.string().allow('').max(80).optional(),
    note: Joi.string().allow('').max(500).optional(),
});

const router = express.Router();
router.use(authenticateToken);

// Quem pode pedir material (solicitante, almoxarife, aprovador, admin) pode pedir compra
router.get('/check', requirePermission(PERMISSIONS.ORDER_CREATE), c.check);
router.post('/', requirePermission(PERMISSIONS.ORDER_CREATE), validate(solicitacaoSchema), (req, res, next) => {
    if (req.body.productId === '') req.body.productId = null;
    if (req.body.sectorId === '') req.body.sectorId = null;
    next();
}, c.create);
router.get('/', requirePermission(PERMISSIONS.ORDER_CREATE), c.getAll);
router.patch('/:id/forecast', requirePermission(PERMISSIONS.ENTRY_WRITE), validate(forecastSchema), c.setForecast);
router.patch('/:id/status', requirePermission(PERMISSIONS.ORDER_CREATE), validate(statusSchema), c.setStatus);

module.exports = { router, solicitacaoSchema };
