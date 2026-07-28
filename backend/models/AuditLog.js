const mongoose = require('mongoose');

// Log de auditoria: quem fez o quê, quando e (quando aplicável) em cima de
// qual registro. Nunca é exposto para escrita via API — só o próprio backend
// grava (ver services/auditLogger.js), para que não possa ser adulterado
// pelos usuários do sistema.
const auditLogSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    username: { type: String }, // preservado mesmo que o usuário seja removido depois
    action: { type: String, required: true }, // ex: 'auth.login_success', 'order.authorize', 'product.create'
    entity: { type: String }, // ex: 'Order', 'Product'
    entityId: { type: String },
    details: { type: mongoose.Schema.Types.Mixed },
    ip: { type: String },
}, { timestamps: { createdAt: true, updatedAt: false } });

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ userId: 1 });
auditLogSchema.index({ action: 1 });

auditLogSchema.set('toJSON', {
    transform: (document, returnedObject) => {
        returnedObject.id = returnedObject._id.toString();
        delete returnedObject._id;
        delete returnedObject.__v;
    }
});

module.exports = mongoose.model('AuditLog', auditLogSchema);
