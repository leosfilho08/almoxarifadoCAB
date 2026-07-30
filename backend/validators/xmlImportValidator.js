const Joi = require('joi');

const objectId = () => Joi.string().hex().length(24);

const finalizeImportSchema = Joi.object({
    invoice: Joi.object({
        number: Joi.string().required(),
        issueDate: Joi.alternatives(Joi.date(), Joi.string()).required(),
    }).required(),
    supplier: Joi.object({
        // O frontend sempre manda os dois campos, com null no lado não usado
        // (fornecedor já existe -> id preenchido, data null; fornecedor novo
        // -> o contrário). `.optional()` sozinho só permite omitir a chave,
        // não aceita o valor null explícito — por isso o .allow(null) abaixo.
        id: objectId().allow(null).optional(),
        data: Joi.object({
            cnpj: Joi.string().allow('').optional(),
            name: Joi.string().required(),
            contactPerson: Joi.string().required(),
            phone: Joi.string().required(),
            email: Joi.string().required(),
        }).allow(null).optional(),
    }).required(),
    items: Joi.array().items(Joi.object({
        // Mesma lógica: produto existente -> productId preenchido, newProduct
        // null; produto novo -> o contrário.
        productId: objectId().allow(null).optional(),
        newProduct: Joi.object({
            name: Joi.string().required(),
            description: Joi.string().allow('').optional(),
            categoryId: objectId().optional(),
            unit: Joi.string().optional(),
        }).allow(null).optional(),
        price: Joi.number().min(0).required(),
        quantity: Joi.number().min(0.01).required(),
    })).min(1).required(),
    notes: Joi.string().allow('').optional(),
    discount: Joi.number().min(0).optional(),
});

module.exports = { finalizeImportSchema };
