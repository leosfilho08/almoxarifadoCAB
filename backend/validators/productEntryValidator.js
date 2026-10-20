const Joi = require('joi');

const objectId = () => Joi.string().hex().length(24);

const productEntryItemSchema = Joi.object({
    productId: objectId().required(),
    quantity: Joi.number().integer().min(1).required(),
    unitType: Joi.string().valid('pack', 'fraction').default('pack'),
    price: Joi.number().min(0).required(),
});

const productEntrySchema = Joi.object({
    invoiceNumber: Joi.string().required(),
    supplierId: objectId().required(),
    issueDate: Joi.date().required(),
    items: Joi.array().items(productEntryItemSchema).min(1).required(),
    notes: Joi.string().optional().allow(''),
    discount: Joi.number().min(0).optional(),
    documentType: Joi.string().valid('NF-e', 'NFC-e', 'Cupom', 'Manual').optional(),
    accessKey: Joi.string().allow('').pattern(/^\d{0,44}$/).optional(),
    totalValue: Joi.number().min(0).optional(),
});

module.exports = { productEntrySchema };
