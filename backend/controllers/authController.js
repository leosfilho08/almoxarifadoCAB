const User = require('../models/User');
const jwt = require('jsonwebtoken');
const { logAudit } = require('../services/auditLogger');

// @desc    Autentica um usuário e retorna um token
// @route   POST /auth/login
// @access  Public
const login = async (req, res, next) => {
    try {
        const { username, password } = req.body;

        const user = await User.findOne({ username }).select('+password').populate('patrimonySector');

        if (user && (await user.comparePassword(password))) {
            const payload = {
                id: user._id,
                username: user.username,
                role: user.role,
            };

            const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '8h' });

            // Usa toJSON() (não toObject()) para que o transform do schema rode —
            // é ele quem converte _id -> id (inclusive nos sub-documentos populados,
            // como patrimonySector) e remove a senha do payload. toObject() ignora
            // esse transform, então o antigo `user.toObject()` devolvia _id cru e
            // fazia o setor de patrimônio parecer não vinculado no frontend.
            res.json({ token, user: user.toJSON() });
            logAudit({ req, action: 'auth.login_success', entity: 'User', entityId: user._id, userId: user._id, username: user.username });
        } else {
            res.status(401).json({ message: 'Nome de utilizador ou senha inválidos.' });
            // Nunca loga a senha tentada — só o username informado (mesmo que
            // não exista), para dar visibilidade de tentativas de força bruta.
            logAudit({ req, action: 'auth.login_failure', entity: 'User', username });
        }
    } catch (error) {
        next(error);
    }
};

// @desc    Obtém os dados do usuário logado
// @route   GET /auth/me
// @access  Private
const getMe = async (req, res, next) => {
    try {
        // req.user é populado pelo middleware de autenticação
        const user = await User.findById(req.user.id).populate('patrimonySector');
        if (user) {
            res.json(user);
        } else {
            res.status(404).json({ message: 'Usuário não encontrado.' });
        }
    } catch (error) {
        next(error);
    }
};

module.exports = {
    login,
    getMe,
};
