const Joi = require('joi');

const sectorSchema = Joi.object({
    name: Joi.string().required(),
});

module.exports = { sectorSchema };
