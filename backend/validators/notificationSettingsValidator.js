const Joi = require('joi');

const notificationSettingsSchema = Joi.object({
    orderCreatedSubject: Joi.string().min(1).required(),
    orderCreatedBody: Joi.string().min(1).required(),
});

module.exports = { notificationSettingsSchema };
