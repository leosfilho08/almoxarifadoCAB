const Joi = require('joi');

const objectId = () => Joi.string().hex().length(24);

const patrimonyMovementCreateSchema = Joi.object({
    patrimonyId: objectId().required(),
    originSector: objectId().required(),
    destinationSector: objectId().required(),
    quantity: Joi.number().min(1).required(),
    requestedBy: objectId().required(),
    reason: Joi.string().allow('').optional(),
});

const patrimonyMovementStatusSchema = Joi.object({
    status: Joi.string().valid('Pendente', 'Autorizado', 'Negado', 'Cancelado').required(),
});

module.exports = { patrimonyMovementCreateSchema, patrimonyMovementStatusSchema };
