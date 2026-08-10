const User = require('../models/User');
const createGenericController = require('./genericController');

const baseController = createGenericController(User, 'patrimonySector');

// Normaliza patrimonySector: '' (opção "Nenhum" no formulário) precisa virar
// null antes de chegar no Mongoose, senão o cast para ObjectId lança erro.
const normalizeBody = (req, res, next) => {
    if (req.body.patrimonySector === '') {
        req.body.patrimonySector = null;
    }
    next();
};

const userController = {
    ...baseController,
    create: (req, res, next) => normalizeBody(req, res, () => baseController.create(req, res, next)),
    update: (req, res, next) => normalizeBody(req, res, () => baseController.update(req, res, next)),
};

// Adiciona a lógica específica de atualizar a senha
userController.updatePassword = async (req, res, next) => {
    try {
        const user = await User.findById(req.params.id);
        if (!user) {
            return res.status(404).json({ message: 'Usuário não encontrado.' });
        }
        
        user.password = req.body.password;
        await user.save(); // O hook pre-save irá criptografar a nova senha

        res.json({ message: 'Senha atualizada com sucesso.' });
    } catch (error) {
        next(error);
    }
};

module.exports = userController;
