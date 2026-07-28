const Joi = require('joi');

const emailField = Joi.string().email({ tlds: false }).allow('', null).optional();

const createUserSchema = Joi.object({
    name: Joi.string().min(3).required(),
    username: Joi.string().alphanum().min(3).required(),
    password: Joi.string().min(4).required(),
    role: Joi.string().valid('Admin', 'Operador').required(),
    email: emailField,
});

const updateUserSchema = Joi.object({
    name: Joi.string().min(3).required(),
    username: Joi.string().alphanum().min(3).required(),
    role: Joi.string().valid('Admin', 'Operador').required(),
    email: emailField,
});

const updatePasswordSchema = Joi.object({
    password: Joi.string().min(4).required(),
});

module.exports = {
    createUserSchema,
    updateUserSchema,
    updatePasswordSchema,
};
