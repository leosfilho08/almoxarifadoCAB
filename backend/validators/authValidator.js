const Joi = require('joi');

const loginSchema = Joi.object({
    username: Joi.string().required().messages({
        'string.empty': 'O nome de usuário é obrigatório.',
        'any.required': 'O nome de usuário é obrigatório.',
    }),
    password: Joi.string().required().messages({
        'string.empty': 'A senha é obrigatória.',
        'any.required': 'A senha é obrigatória.',
    }),
});

module.exports = { loginSchema };
