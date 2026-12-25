/**
 * Plugins globais do Mongoose.
 * DEVE ser carregado antes de qualquer model (é o primeiro require do index.js e dos scripts).
 *
 * - Padroniza a saída JSON de TODOS os schemas: `_id` vira `id`, remove `__v` e nunca expõe `password`.
 */
const mongoose = require('mongoose');

mongoose.set('strictQuery', true);
// Mongoose 9 recusa atualizações em etapas (array) por padrão; as migrações de backups antigos usam esse formato
mongoose.set('updatePipeline', true);

mongoose.plugin((schema) => {
    const transform = (doc, ret) => {
        if (ret._id !== undefined) {
            ret.id = ret._id.toString();
            delete ret._id;
        }
        delete ret.__v;
        delete ret.password;
        return ret;
    };
    const existing = schema.get('toJSON') || {};
    schema.set('toJSON', { ...existing, virtuals: false, transform });
    schema.set('toObject', { ...(schema.get('toObject') || {}) });
});

module.exports = mongoose;
