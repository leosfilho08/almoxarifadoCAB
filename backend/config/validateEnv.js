const Joi = require('joi');

// Valida as variáveis de ambiente antes de qualquer outra coisa subir (ex: a
// conexão com o Mongo). Sem isso, um JWT_SECRET ausente só quebraria de forma
// confusa no primeiro login, muito depois do servidor já estar "no ar".
const envSchema = Joi.object({
    MONGO_URI: Joi.string().required(),
    JWT_SECRET: Joi.string().min(16).required().messages({
        'string.min': 'JWT_SECRET deve ter pelo menos 16 caracteres.',
    }),
    PORT: Joi.number().optional(),
    NODE_ENV: Joi.string().valid('development', 'production', 'test').optional(),
    CORS_ORIGIN: Joi.string().allow('').optional(),
}).unknown(true);

const validateEnv = () => {
    const { error } = envSchema.validate(process.env);
    if (error) {
        console.error('Configuração inválida no .env:');
        console.error(`  - ${error.details.map((d) => d.message).join('\n  - ')}`);
        console.error('\nConsulte backend/.env.example para as chaves necessárias.');
        process.exit(1);
    }
};

module.exports = validateEnv;
