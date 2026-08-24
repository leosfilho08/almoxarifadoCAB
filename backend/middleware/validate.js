const validate = (schema) => (req, res, next) => {
    const { error, value } = schema.validate(req.body, {
        abortEarly: false, // Retorna todos os erros, não apenas o primeiro
        stripUnknown: true, // Remove campos não definidos no schema
    });

    if (error) {
        const errors = error.details.map((detail) => detail.message).join(', ');
        // Retorna um erro 400 Bad Request com os detalhes da validação
        return res.status(400).json({ message: `Erro de validação: ${errors}` });
    }

    // Sem isso, `stripUnknown`/coerções do Joi (ex: string -> number) eram
    // calculadas e descartadas: req.body seguia exatamente como chegou do
    // cliente, sem os campos desconhecidos removidos.
    req.body = value;

    next();
};

module.exports = validate;
