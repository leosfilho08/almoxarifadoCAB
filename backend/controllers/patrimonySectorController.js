const PatrimonySector = require('../models/PatrimonySector');
const Patrimony = require('../models/Patrimony');
const createGenericController = require('./genericController');

const baseController = createGenericController(PatrimonySector, '', { sort: { name: 1 } });

const patrimonySectorController = {
    ...baseController,
    remove: async (req, res, next) => {
        try {
            const linkedPatrimonies = await Patrimony.countDocuments({ sector: req.params.id });
            if (linkedPatrimonies > 0) {
                return res.status(400).json({ message: 'Não é possível excluir o setor pois existem patrimônios vinculados a ele.' });
            }
            await baseController.remove(req, res, next);
        } catch (error) {
            next(error);
        }
    }
};

module.exports = patrimonySectorController;
