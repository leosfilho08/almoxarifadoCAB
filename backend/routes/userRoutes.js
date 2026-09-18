const express = require('express');
const userController = require('../controllers/userController');
const { authenticateAdmin } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createUserSchema, updateUserSchema, updatePasswordSchema } = require('../validators/userValidator');

const router = express.Router();

// Todas as rotas de usuário requerem privilégios de administrador
router.use(authenticateAdmin);

router.route('/')
    .get(userController.getAll)
    .post(validate(createUserSchema), userController.create);

router.route('/:id')
    .get(userController.getById)
    .put(validate(updateUserSchema), userController.update)
    .delete(userController.remove);

router.patch('/:id/password', validate(updatePasswordSchema), userController.updatePassword);

module.exports = router;
