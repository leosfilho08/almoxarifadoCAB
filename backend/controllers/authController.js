const User = require('../models/User');
const jwt = require('jsonwebtoken');
const { permissionsOf } = require('../config/permissions');
const seg = require('../utils/security');
const { registrarAuditoria } = require('../utils/audit');

// @desc    Autentica um usuário e retorna um token
// @route   POST /auth/login
// @access  Public
const login = async (req, res, next) => {
    try {
        const { username, password } = req.body;

        // Bloqueio por excesso de tentativas (força bruta)
        const espera = seg.segundosBloqueado(username, req.ip);
        if (espera > 0) {
            return res.status(429).json({ message: `Muitas tentativas. Tente de novo em ${Math.ceil(espera / 60)} minuto(s).` });
        }

        const user = await User.findOne({ username }).select('+password');

        if (user && (await user.comparePassword(password))) {
            seg.limparFalhas(username, req.ip);
            const payload = {
                id: user._id,
                username: user.username,
                name: user.name,
                role: user.role,
            };

            const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '8h' });

            // Retorna o usuário sem a senha
            const userResponse = user.toJSON();
            delete userResponse.password;
            userResponse.permissions = permissionsOf(user);   // a interface monta o menu por permissão
            // Senha padrão ou fraca (ex.: admin/admin): a interface obriga a troca antes de continuar
            userResponse.mustChangePassword = !!user.mustChangePassword || seg.ehSenhaFraca(password, user.username);

            registrarAuditoria(req, { acao: 'login', entidade: 'usuario', entidadeId: user._id, descricao: `Login de ${user.username}`, usuario: user });
            res.json({ token, user: userResponse });
        } else {
            const r = seg.registrarFalha(username, req.ip);
            registrarAuditoria(req, { acao: 'login_falhou', entidade: 'usuario', descricao: `Tentativa de login falhou para "${String(username || '').slice(0, 40)}"` });
            res.status(401).json({
                message: r.bloqueado
                    ? 'Muitas tentativas. Acesso bloqueado por 15 minutos.'
                    : `Usuário ou senha inválidos.${r.restantes <= 2 ? ` Restam ${r.restantes} tentativa(s).` : ''}`,
            });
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

// @desc    Troca a própria senha (obrigatória quando a atual é padrão ou fraca)
// @route   POST /auth/change-password
// @access  Private
const changePassword = async (req, res, next) => {
    try {
        const { currentPassword, newPassword } = req.body || {};
        const user = await User.findById(req.user.id).select('+password');
        if (!user) return res.status(404).json({ message: 'Usuário não encontrado.' });
        if (!(await user.comparePassword(String(currentPassword || '')))) {
            return res.status(400).json({ message: 'A senha atual está incorreta.' });
        }
        const problema = seg.validarSenha(newPassword, user.username);
        if (problema) return res.status(400).json({ message: problema });
        if (String(newPassword) === String(currentPassword)) return res.status(400).json({ message: 'A nova senha precisa ser diferente da atual.' });

        user.password = String(newPassword);
        user.mustChangePassword = false;
        await user.save();
        registrarAuditoria(req, { acao: 'senha_alterada', entidade: 'usuario', entidadeId: user._id, descricao: `${user.username} trocou a própria senha` });
        res.json({ message: 'Senha alterada com sucesso.' });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    changePassword,
    login,
    getMe,
};
