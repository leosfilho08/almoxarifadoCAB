const Joi = require('joi');

const objectId = () => Joi.string().hex().length(24);

const orderItemSchema = Joi.object({
    productId: objectId().required(),
    quantity: Joi.number().integer().min(1).required(),
    unitType: Joi.string().valid('pack', 'fraction').default('pack'),
});

const createOrderSchema = Joi.object({
    sectorId: objectId().required(),
    items: Joi.array().items(orderItemSchema).min(1).required(),
    comments: Joi.string().allow('').max(1000).optional(),
    // createdBy é adicionado pelo controller, não vem do cliente
});

const updateOrderItemsSchema = Joi.object({
    items: Joi.array().items(orderItemSchema).min(1).required().messages({
        'array.min': 'O pedido deve conter pelo menos um item.',
        'any.required': 'A lista de itens é obrigatória.',
    }),
    comments: Joi.string().allow('').max(1000).optional(),
});

const addOrderItemsSchema = Joi.object({
    items: Joi.array().items(orderItemSchema).min(1).required().messages({
        'array.min': 'Informe ao menos um item para adicionar.',
        'any.required': 'A lista de itens é obrigatória.',
    }),
});

const updateOrderStatusSchema = Joi.object({
    status: Joi.string().valid('Pendente', 'Autorizado', 'Negado').required().messages({
        'any.only': 'O status deve ser um de: Pendente, Autorizado ou Negado.',
        'any.required': 'O campo status é obrigatório.',
    }),
    // Motivo informado ao negar (aparece para quem pediu)
    reason: Joi.string().trim().max(300).allow('').optional(),
});

const orderReturnSchema = Joi.object({
    items: Joi.array().items(orderItemSchema).min(1).required().messages({
        'array.min': 'Informe ao menos um item para devolver.',
        'any.required': 'A lista de itens é obrigatória.',
    }),
    reason: Joi.string().allow('').max(500).optional(),
});

module.exports = {
    orderReturnSchema,
    createOrderSchema,
    updateOrderItemsSchema,
    addOrderItemsSchema,
    updateOrderStatusSchema,
};
