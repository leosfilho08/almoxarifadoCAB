const Joi = require('joi');

const productSchema = Joi.object({
    name: Joi.string().required(),
    description: Joi.string().required(),
    category: Joi.string().hex().length(24).required().messages({
        'string.hex': 'O ID da categoria deve ser um hexadecimal válido.',
        'string.length': 'O ID da categoria deve ter 24 caracteres.',
        'any.required': 'A categoria é obrigatória.',
    }),
    quantity: Joi.number().integer().min(0).required(),
    unit: Joi.string().required(),
    price: Joi.number().min(0).optional(),
    reorderPoint: Joi.number().min(0).allow(null, '').optional(),
    idealStock: Joi.number().min(0).allow(null, '').optional(),
    barcode: Joi.string().allow('').max(20).optional(),
    aliases: Joi.array().items(Joi.string().allow('').max(60)).max(30).optional(),
    details: Joi.string().allow('').max(800).optional(),
    fractionUnit: Joi.string().allow('').max(40).optional(),
    unitsPerPack: Joi.number().integer().min(1).max(100000).optional(),
    looseQuantity: Joi.number().integer().min(0).optional(),
    storageLocation: Joi.string().hex().length(24).allow(null, '').optional(),
});

module.exports = { productSchema };
