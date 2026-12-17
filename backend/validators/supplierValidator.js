const Joi = require('joi');

const supplierSchema = Joi.object({
    name: Joi.string().required(),
    tradeName: Joi.string().allow('').max(120).optional(),
    address: Joi.string().allow('').max(300).optional(),
    latitude: Joi.number().min(-90).max(90).allow(null).optional(),
    longitude: Joi.number().min(-180).max(180).allow(null).optional(),
    isActive: Joi.boolean().optional(),
    cnpj: Joi.string().optional().allow(''),
    contactPerson: Joi.string().required(),
    phone: Joi.string().required(),
    email: Joi.string().email().required(),
});

module.exports = { supplierSchema };
