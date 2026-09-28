const User = require('../models/User');
const jwt = require('jsonwebtoken');
const { permissionsOf } = require('../config/permissions');

// @desc    Autentica um usuário e retorna um token
// @route   POST /auth/login
// @access  Public
const login = async (req, res, next) => {
    try {
        const { username, password } = req.body;
        
        const user = await User.findOne({ username }).select('+password');

        if (user && (await user.comparePassword(password))) {
            const payload = {
                id: user._id,
                username: user.username,
                role: user.role,
            };

            const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '8h' });

            // Retorna o usuário sem a senha
            const userResponse = user.toJSON();
            delete userResponse.password;
            userResponse.permissions = permissionsOf(user);   // a interface monta o menu por permissão

            res.json({ token, user: userResponse });
        } else {
            res.status(401).json({ message: 'Nome de utilizador ou senha inválidos.' });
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
        const user = await User.findById(req.user.id);
        if (user) {
            res.json({ ...user.toJSON(), permissions: permissionsOf(user) });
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
