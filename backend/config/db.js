const mongoose = require('mongoose');

/**
 * Conecta ao MongoDB.
 * - MONGO_URI: string de conexão (ex.: mongodb://localhost:27017/gap_cab)
 * - MONGODB_URI: usado quando não há MONGO_URI (nome que alguns provedores preenchem sozinhos)
 * - MONGO_DB  (opcional): força o nome do banco, útil quando a URI não tem o nome
 *   (ex.: MONGO_URI=mongodb://localhost:27017/  +  MONGO_DB=test)
 */
const connectDB = async () => {
    const uri = process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/gap_cab';
    const options = {
        maxPoolSize: 20,
        serverSelectionTimeoutMS: 10000,
    };
    if (process.env.MONGO_DB) options.dbName = process.env.MONGO_DB;

    try {
        const conn = await mongoose.connect(uri, options);
        console.log(`✔ MongoDB conectado: ${conn.connection.host} / banco "${conn.connection.name}"`);
        return conn;
    } catch (error) {
        console.error(`✖ Erro ao conectar ao MongoDB: ${error.message}`);
        console.error('  Verifique se o serviço MongoDB está em execução e se MONGO_URI (ou MONGODB_URI) está correto.');
        process.exit(1);
    }
};

module.exports = connectDB;
