const Joi = require('joi');

const objectId = () => Joi.string().hex().length(24);

const orderItemSchema = Joi.object({
    productId: objectId().required(),
    quantity: Joi.number().min(0.01).required(),
});

const createOrderSchema = Joi.object({
    sectorId: objectId().required(),
    items: Joi.array().items(orderItemSchema).min(1).required(),
    // createdBy é adicionado pelo controller, não vem do cliente
});

const updateOrderItemsSchema = Joi.object({
    items: Joi.array().items(orderItemSchema).min(1).required().messages({
        'array.min': 'O pedido deve conter pelo menos um item.',
        'any.required': 'A lista de itens é obrigatória.',
    }),
});

const updateOrderStatusSchema = Joi.object({
    status: Joi.string().valid('Pendente', 'Autorizado', 'Negado').required().messages({
        'any.only': 'O status deve ser um de: Pendente, Autorizado ou Negado.',
        'any.required': 'O campo status é obrigatório.',
    }),
});

module.exports = { 
    createOrderSchema,
    updateOrderItemsSchema,
    updateOrderStatusSchema
};