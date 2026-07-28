const Joi = require('joi');

const categoryField = Joi.string().hex().length(24).required().messages({
    'string.hex': 'O ID da categoria deve ser um hexadecimal válido.',
    'string.length': 'O ID da categoria deve ter 24 caracteres.',
    'any.required': 'A categoria é obrigatória.',
});

// Quantidade só pode ser definida na criação (estoque inicial). Depois disso,
// só pode mudar via entradas de NF-e, pedidos autorizados ou devoluções —
// nunca por edição direta, senão o Kardex e os relatórios de inventário
// perdem a rastreabilidade e passam a divergir do estoque real.
const productCreateSchema = Joi.object({
    name: Joi.string().required(),
    description: Joi.string().required(),
    category: categoryField,
    quantity: Joi.number().min(0).required(),
    unit: Joi.string().required(),
    price: Joi.number().min(0).optional(),
});

const productUpdateSchema = Joi.object({
    name: Joi.string().required(),
    description: Joi.string().required(),
    category: categoryField,
    unit: Joi.string().required(),
    price: Joi.number().min(0).optional(),
    // Aceita o campo (o formulário reenvia o valor atual sem alterá-lo), mas o
    // controller ignora e nunca aplica essa mudança — ver productController.update.
    quantity: Joi.number().min(0).optional(),
});

module.exports = { productSchema: productCreateSchema, productCreateSchema, productUpdateSchema };
