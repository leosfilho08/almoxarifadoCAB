const errorHandler = (err, req, res, next) => {
    console.error(err);
    // Este é o último ponto de defesa: se ele mesmo falhar, a pessoa recebe a
    // página de erro crua do Express em vez de uma mensagem. Nunca deixa escapar.
    try {
        tratar(err, res);
    } catch (falhaInterna) {
        console.error('Falha no próprio tratador de erros:', falhaInterna);
        if (!res.headersSent) res.status(500).json({ message: 'Erro interno do servidor.' });
    }
};

const tratar = (err, res) => {
    let statusCode = err.statusCode || 500;
    let message = err.message || 'Erro interno do servidor';

    // Corpo maior que o limite da rota (ver middleware/bodyLimits)
    if (err.type === 'entity.too.large') {
        statusCode = 413;
        message = 'O envio é grande demais. Divida em partes menores e tente de novo.';
    }

    // Erro de validação do Mongoose
    if (err.name === 'ValidationError') {
        statusCode = 400;
        message = Object.values(err.errors).map(val => val.message).join(', ');
    }
    
    // Erro de chave duplicada do MongoDB (err.keyValue pode vir ausente dependendo do banco/driver)
    if (err.code === 11000) {
        statusCode = 409; // Conflict
        const field = err.keyValue ? Object.keys(err.keyValue)[0] : null;
        message = field ? `Já existe um registro com este valor para o campo '${field}'.` : 'Já existe um registro com este mesmo valor.';
    }

    // Erro de cast do Mongoose (ID inválido)
    if (err.name === 'CastError') {
        statusCode = 400;
        message = `O ID fornecido para '${err.path}' é inválido.`;
    }

    res.status(statusCode).json({
        message,
        stack: process.env.NODE_ENV === 'production' ? null : err.stack,
    });
};


module.exports = errorHandler;
