const Joi = require('joi');

const objectId = () => Joi.string().hex().length(24);

const orderReturnItemSchema = Joi.object({
    productId: objectId().required(),
    quantity: Joi.number().min(0.01).required(),
});

const createOrderReturnSchema = Joi.object({
    orderId: objectId().required(),
    items: Joi.array().items(orderReturnItemSchema).min(1).required(),
    reason: Joi.string().required(),
});

module.exports = { createOrderReturnSchema };
