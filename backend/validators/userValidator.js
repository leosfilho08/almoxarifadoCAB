const Joi = require('joi');

const createUserSchema = Joi.object({
    name: Joi.string().min(3).required(),
    username: Joi.string().alphanum().min(3).required(),
    email: Joi.string().email({ tlds: { allow: false } }).allow('').optional(),
    phone: Joi.string().max(30).allow('').optional(),
    password: Joi.string().min(4).required(),
    role: Joi.string().valid(...require('../config/permissions').ROLES).required(),
    patrimonySectors: Joi.array().items(Joi.string().hex().length(24)).max(100).optional(),
});

const updateUserSchema = Joi.object({
    name: Joi.string().min(3).required(),
    username: Joi.string().alphanum().min(3).required(),
    email: Joi.string().email({ tlds: { allow: false } }).allow('').optional(),
    phone: Joi.string().max(30).allow('').optional(),
    role: Joi.string().valid(...require('../config/permissions').ROLES).required(),
    patrimonySectors: Joi.array().items(Joi.string().hex().length(24)).max(100).optional(),
});

const updatePasswordSchema = Joi.object({
    password: Joi.string().min(4).required(),
});

module.exports = {
    createUserSchema,
    updateUserSchema,
    updatePasswordSchema,
};
