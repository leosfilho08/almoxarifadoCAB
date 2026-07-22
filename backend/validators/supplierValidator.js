const Joi = require('joi');

const supplierSchema = Joi.object({
    name: Joi.string().required(),
    cnpj: Joi.string().optional().allow(''),
    contactPerson: Joi.string().required(),
    phone: Joi.string().required(),
    email: Joi.string().email().required(),
});

module.exports = { supplierSchema };
