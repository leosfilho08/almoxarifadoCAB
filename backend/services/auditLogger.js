const AuditLog = require('../models/AuditLog');

// Best-effort: auditoria nunca pode derrubar a ação que está sendo auditada.
// Chamado sem `await` pelos callers (fire-and-forget), depois de responder.
const logAudit = async ({ req, action, entity, entityId, details, userId, username }) => {
    try {
        await AuditLog.create({
            userId: userId ?? req?.user?.id,
            username: username ?? req?.user?.username,
            action,
            entity,
            entityId: entityId ? String(entityId) : undefined,
            details,
            ip: req?.ip,
        });
    } catch (error) {
        console.error('Falha ao registrar log de auditoria:', error.message);
    }
};

module.exports = { logAudit };
