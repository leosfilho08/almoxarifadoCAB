const Joi = require('joi');

const categoryField = Joi.string().hex().length(24).required().messages({
    'string.hex': 'O ID da categoria deve ser um hexadecimal válido.',
    'string.length': 'O ID da categoria deve ter 24 caracteres.',
    'any.required': 'A categoria é obrigatória.',
});

const productCreateSchema = Joi.object({
    name: Joi.string().required(),
    description: Joi.string().required(),
    category: categoryField,
    quantity: Joi.number().min(0).required(),
    unit: Joi.string().required(),
    price: Joi.number().min(0).optional(),
});

// Admin pode corrigir a quantidade em qualquer edição (ex: contagem física).
// productController.update registra a mudança no log de auditoria com o
// valor antigo e novo, já que isso não passa pelo rastro de movimentação do
// Kardex (diferente de entradas/pedidos/devoluções).
const productUpdateSchema = Joi.object({
    name: Joi.string().required(),
    description: Joi.string().required(),
    category: categoryField,
    unit: Joi.string().required(),
    price: Joi.number().min(0).optional(),
    quantity: Joi.number().min(0).required(),
});

module.exports = { productSchema: productCreateSchema, productCreateSchema, productUpdateSchema };
