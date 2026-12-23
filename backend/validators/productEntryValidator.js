const Joi = require('joi');

const objectId = () => Joi.string().hex().length(24);

const productEntryItemSchema = Joi.object({
    productId: objectId().required(),
    quantity: Joi.number().integer().min(1).required(),
    unitType: Joi.string().valid('pack', 'fraction').default('pack'),
    price: Joi.number().min(0).required(),
    storageLocationId: objectId().allow(null, '').optional(),
    destino: Joi.string().valid('estoque', 'consumo').default('estoque'),
    expiryDate: Joi.date().allow(null, '').optional(),
});

const productEntrySchema = Joi.object({
    compraRapida: Joi.boolean().optional(),
    // Na compra rápida o número e o fornecedor são opcionais (o servidor completa)
    invoiceNumber: Joi.when('compraRapida', { is: true, then: Joi.string().allow('', null).optional(), otherwise: Joi.string().required() }),
    supplierId: Joi.when('compraRapida', { is: true, then: objectId().allow('', null).optional(), otherwise: objectId().required() }),
    issueDate: Joi.date().required(),
    items: Joi.array().items(productEntryItemSchema).min(1).required(),
    notes: Joi.string().optional().allow(''),
    discount: Joi.number().min(0).optional(),
    documentType: Joi.string().valid('NF-e', 'NFC-e', 'Cupom', 'Manual').optional(),
    accessKey: Joi.string().allow('').pattern(/^\d{0,44}$/).optional(),
    totalValue: Joi.number().min(0).optional(),
    // "Uso e consumo": setor que consumiu (obrigatório quando algum item é de consumo; conferido no controlador)
    consumo: Joi.object({
        sectorId: objectId().allow('', null).optional(),
        responsavel: Joi.string().allow('').max(120).optional(),
        motivo: Joi.string().allow('').max(300).optional(),
        data: Joi.date().allow('', null).optional(),
    }).optional().allow(null),
});

module.exports = { productEntrySchema };
