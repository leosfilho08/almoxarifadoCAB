const Joi = require('joi');

const objectId = () => Joi.string().hex().length(24);

const patrimonySchema = Joi.object({
    name: Joi.string().required(),
    description: Joi.string().required(),
    tagNumber: Joi.string().required(),
    quantity: Joi.number().min(0).optional(),
    sector: objectId().required(),
    location: objectId().allow(null, '').optional(),
    responsible: objectId().allow(null, '').optional(),
    status: Joi.string().valid('Ativo', 'Inativo', 'Manutenção', 'Baixado').optional(),
    acquisitionDate: Joi.date().required(),
    value: Joi.number().min(0).optional(),
});

module.exports = { patrimonySchema };
