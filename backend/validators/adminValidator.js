const Joi = require('joi');

// Cada coleção do backup é uma lista de documentos com formato variável
// (o formato exato é o do próprio modelo); validamos apenas a "forma" geral
// para blindar o import contra payloads corrompidos antes de apagar o banco.
const collection = () => Joi.array().items(Joi.object().unknown(true)).default([]);

const importDataSchema = Joi.object({
    users: collection(),
    products: collection(),
    categories: collection(),
    sectors: collection(),
    suppliers: collection(),
    orders: collection(),
    productEntries: collection(),
});

module.exports = { importDataSchema };
