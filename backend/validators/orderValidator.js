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
    // Só é usado quando status = 'Autorizado'; permite datar retroativamente
    // um consumo que já havia acontecido presencialmente. Não aceita datas
    // futuras (isso é registro de um consumo já ocorrido, não agendamento).
    effectiveDate: Joi.date().max('now').optional().messages({
        'date.max': 'A data de referência não pode ser no futuro.',
    }),
});

// Usado para corrigir a data de referência de um pedido JÁ autorizado (ex: o
// admin esqueceu de ajustar na hora, ou registrou a data errada) — diferente
// de effectiveDate em updateOrderStatusSchema, que só se aplica no momento
// da autorização em si.
const updateOrderEffectiveDateSchema = Joi.object({
    effectiveDate: Joi.date().max('now').required().messages({
        'date.max': 'A data de referência não pode ser no futuro.',
        'any.required': 'A data de referência é obrigatória.',
    }),
});

module.exports = {
    createOrderSchema,
    updateOrderItemsSchema,
    updateOrderStatusSchema,
    updateOrderEffectiveDateSchema,
};