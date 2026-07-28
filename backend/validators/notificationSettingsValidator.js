const Joi = require('joi');

const notificationSettingsSchema = Joi.object({
    orderCreatedSubject: Joi.string().min(1).required(),
    orderCreatedBody: Joi.string().min(1).required(),
});

const testEmailSchema = Joi.object({
    to: Joi.string().email({ tlds: false }).allow('', null).optional(),
});

module.exports = { notificationSettingsSchema, testEmailSchema };
