const express = require('express');
const Joi = require('joi');
const supplierController = require('../controllers/genericController')(require('../models/Supplier'));
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');
const validate = require('../middleware/validate');
const { supplierSchema } = require('../validators/supplierValidator');

const router = express.Router();

const { lookupCnpj } = require('../utils/cnpjLookup');

/**
 * GET /suppliers/lookup-cnpj/:cnpj — dados públicos do CNPJ para pré-preencher o cadastro.
 * Se já existir fornecedor com esse CNPJ, devolve o cadastro existente (evita duplicar).
 */
router.get('/lookup-cnpj/:cnpj', requirePermission(PERMISSIONS.SUPPLIER_WRITE), async (req, res, next) => {
    try {
        const Supplier = require('../models/Supplier');
        const digits = String(req.params.cnpj || '').replace(/\D/g, '');
        const todos = await Supplier.find({}).select('name tradeName cnpj').lean();
        const existente = todos.find((f) => String(f.cnpj || '').replace(/\D/g, '') === digits);
        if (existente) {
            return res.json({ found: true, existing: { id: String(existente._id), name: existente.name, tradeName: existente.tradeName || '' }, cnpj: digits });
        }
        res.json(await lookupCnpj(digits));
    } catch (error) {
        next(error);
    }
});

router.get('/', authenticateToken, supplierController.getAll);
router.get('/:id', authenticateToken, supplierController.getById);

const ProductEntry = require('../models/ProductEntry');

router.post('/', requirePermission(PERMISSIONS.SUPPLIER_WRITE), validate(supplierSchema), supplierController.create);
router.put('/:id', requirePermission(PERMISSIONS.SUPPLIER_WRITE), validate(supplierSchema), supplierController.update);

/** PATCH /suppliers/:id/location — grava só o endereço/coordenadas (usado direto no roteiro de compras). */
router.patch('/:id/location', requirePermission(PERMISSIONS.SUPPLIER_WRITE), validate(Joi.object({
    address: Joi.string().allow('').max(300).required(),
    latitude: Joi.number().min(-90).max(90).allow(null).optional(),
    longitude: Joi.number().min(-180).max(180).allow(null).optional(),
})), async (req, res, next) => {
    try {
        const Supplier = require('../models/Supplier');
        const set = { address: req.body.address.trim() };
        if ('latitude' in req.body) set.latitude = req.body.latitude;
        if ('longitude' in req.body) set.longitude = req.body.longitude;
        const doc = await Supplier.findByIdAndUpdate(req.params.id, { $set: set }, { new: true }).lean();
        if (!doc) return res.status(404).json({ message: 'Fornecedor não encontrado.' });
        require('../utils/audit').registrarAuditoria(req, { acao: 'alterar', entidade: 'fornecedor', entidadeId: doc._id, descricao: `Endereço de ${doc.tradeName || doc.name}: ${set.address || '(removido)'}` });
        res.json(require('../utils/toClient')(doc));
    } catch (error) { next(error); }
});

router.delete('/:id', requirePermission(PERMISSIONS.SUPPLIER_WRITE), async (req, res, next) => {
    try {
        const { id } = req.params;
        const Supplier = require('../models/Supplier');
        
        // Verifica se o fornecedor está em uso em entradas de produtos
        const isUsed = await ProductEntry.exists({ supplierId: id });
        
        if (isUsed) {
            await Supplier.findByIdAndUpdate(id, { isActive: false });
            return res.status(200).json({ 
                message: 'Fornecedor desativado com sucesso (mantido no histórico por estar vinculado a entradas de produtos).',
                softDeleted: true 
            });
        }
        
        // Se não estiver em uso, removemos fisicamente
        const document = await Supplier.findByIdAndDelete(id);
        if (!document) {
            return res.status(404).json({ message: 'Fornecedor não encontrado.' });
        }
        res.status(204).send();
    } catch (error) {
        next(error);
    }
});

module.exports = router;
