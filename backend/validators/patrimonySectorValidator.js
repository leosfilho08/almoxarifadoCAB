const Joi = require('joi');

const objectId = () => Joi.string().hex().length(24);

const patrimonySectorSchema = Joi.object({
    name: Joi.string().required(),
    description: Joi.string().allow('').optional(),
    responsibleManager: objectId().allow(null, '').optional(),
    administrativeManager: Joi.string().allow('').optional(),
    environmentPhoto: Joi.string().allow('').optional(),
    isActive: Joi.boolean().optional(),
});

module.exports = { patrimonySectorSchema };
