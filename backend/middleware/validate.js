const validate = (schema) => (req, res, next) => {
    const { error } = schema.validate(req.body, {
        abortEarly: false, // Retorna todos os erros, não apenas o primeiro
        stripUnknown: true, // Remove campos não definidos no schema
    });

    if (error) {
        const errors = error.details.map((detail) => detail.message).join(', ');
        // Retorna um erro 400 Bad Request com os detalhes da validação
        return res.status(400).json({ message: `Erro de validação: ${errors}` });
    }

    next();
};

module.exports = validate;
