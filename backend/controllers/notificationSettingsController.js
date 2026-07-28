const { NotificationSettings, SINGLETON_ID } = require('../models/NotificationSettings');

const getSettings = async (req, res, next) => {
    try {
        // Cria o documento padrão na primeira leitura, para a tela sempre ter
        // algo para exibir/editar mesmo antes de qualquer configuração manual.
        const settings = await NotificationSettings.findByIdAndUpdate(
            SINGLETON_ID,
            {},
            { new: true, upsert: true, setDefaultsOnInsert: true }
        );
        res.json(settings);
    } catch (error) {
        next(error);
    }
};

const updateSettings = async (req, res, next) => {
    try {
        const { orderCreatedSubject, orderCreatedBody } = req.body;
        const settings = await NotificationSettings.findByIdAndUpdate(
            SINGLETON_ID,
            { orderCreatedSubject, orderCreatedBody },
            { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
        );
        res.json(settings);
    } catch (error) {
        next(error);
    }
};

module.exports = { getSettings, updateSettings };
