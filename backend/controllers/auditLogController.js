const AuditLog = require('../models/AuditLog');

// Somente leitura de propósito: não existe endpoint de criação/edição/remoção
// para logs de auditoria via API — só o próprio backend grava (auditLogger.js).
const getAuditLogs = async (req, res, next) => {
    try {
        const { username, action, entity, startDate, endDate, page = 1, limit = 50 } = req.query;
        const filter = {};

        if (username) filter.username = new RegExp(username, 'i');
        if (action) filter.action = new RegExp(action, 'i');
        if (entity) filter.entity = entity;
        if (startDate || endDate) {
            filter.createdAt = {};
            if (startDate) filter.createdAt.$gte = new Date(startDate);
            if (endDate) {
                const end = new Date(endDate);
                end.setHours(23, 59, 59, 999);
                filter.createdAt.$lte = end;
            }
        }

        const pageNum = Math.max(1, parseInt(page, 10) || 1);
        const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));

        const [logs, total] = await Promise.all([
            AuditLog.find(filter).sort({ createdAt: -1 }).skip((pageNum - 1) * limitNum).limit(limitNum),
            AuditLog.countDocuments(filter),
        ]);

        res.json({ logs, total, page: pageNum, limit: limitNum });
    } catch (error) {
        next(error);
    }
};

module.exports = { getAuditLogs };
