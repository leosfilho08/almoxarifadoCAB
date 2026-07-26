const errorHandler = (err, req, res, next) => {
    console.error(err);

    let statusCode = err.statusCode || 500;
    let message = err.message || 'Erro interno do servidor';

    // Erro de validação do Mongoose
    if (err.name === 'ValidationError') {
        statusCode = 400;
        message = Object.values(err.errors).map(val => val.message).join(', ');
    }
    
    // Erro de chave duplicada do MongoDB
    if (err.code === 11000) {
        statusCode = 409; // Conflict
        const field = Object.keys(err.keyValue)[0];
        message = `Já existe um registro com este valor para o campo '${field}'.`;
    }

    // Erro de cast do Mongoose (ID inválido)
    if (err.name === 'CastError') {
        statusCode = 400;
        message = `O ID fornecido para '${err.path}' é inválido.`;
    }

    // Erro do Multer (ex: arquivo maior que o limite permitido)
    if (err.name === 'MulterError') {
        statusCode = 400;
        message = err.code === 'LIMIT_FILE_SIZE'
            ? 'Arquivo excede o tamanho máximo permitido.'
            : `Erro no upload do arquivo: ${err.message}`;
    }

    res.status(statusCode).json({
        message,
        stack: process.env.NODE_ENV === 'production' ? null : err.stack,
    });
};

module.exports = errorHandler;
