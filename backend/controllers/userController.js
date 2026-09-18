const User = require('../models/User');
const createGenericController = require('./genericController');

const userController = createGenericController(User);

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
