const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { can, permissionsOf } = require('../config/permissions');

function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (token == null) {
        return res.status(401).json({ message: 'Token de autenticação não fornecido.' });
    }

    jwt.verify(token, process.env.JWT_SECRET, (err, userPayload) => {
        if (err) {
            return res.status(403).json({ message: 'Token inválido ou expirado.' });
        }
        req.user = userPayload;
        next();
    });
}

function authenticateAdmin(req, res, next) {
    authenticateToken(req, res, () => {
        if (req.user && req.user.role === 'Admin') {
            next();
        } else {
            res.status(403).json({ message: 'Acesso negado. Recurso exclusivo para administradores.' });
        }
    });
}

/**
 * Exige uma PERMISSÃO (e não um papel específico) — ver config/permissions.js.
 * Uso: router.post('/', requirePermission(PERMISSIONS.PRODUCT_WRITE), controller.create)
 */
function requirePermission(permission) {
    return (req, res, next) => {
        authenticateToken(req, res, () => {
            if (can(req.user, permission)) return next();
            res.status(403).json({ message: 'Acesso negado: seu perfil não tem permissão para esta ação.' });
        });
    };
}

/** Lista as permissões do usuário logado (a interface usa para montar o menu). */
function attachPermissions(req) {
    return permissionsOf(req.user);
}

module.exports = { authenticateToken, authenticateAdmin, requirePermission, attachPermissions };
