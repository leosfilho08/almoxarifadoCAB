const PatrimonyLocation = require('../models/PatrimonyLocation');
const Patrimony = require('../models/Patrimony');
const createGenericController = require('./genericController');

const base = createGenericController(PatrimonyLocation, '', { sort: { name: 1 } });

module.exports = {
    ...base,
    remove: async (req, res, next) => {
        try {
            const linked = await Patrimony.countDocuments({ location: req.params.id });
            if (linked > 0) {
                return res.status(400).json({ message: `Não é possível excluir: existem ${linked} bem(ns) vinculados a este local.` });
            }
            return base.remove(req, res, next);
        } catch (error) {
            next(error);
        }
    },
};
