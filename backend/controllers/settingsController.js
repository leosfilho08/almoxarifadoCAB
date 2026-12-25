const { lerConfiguracoes, gravarConfiguracoes } = require('../utils/settings');

/** O limite padrão de "estoque baixo" é o mesmo das configurações gerais (estoqueBaixoGeral). */
const toClient = (c) => ({ lowStockDefault: c.estoqueBaixoGeral });

/** GET /settings */
exports.get = async (req, res, next) => {
    try {
        res.json(toClient(await lerConfiguracoes()));
    } catch (error) {
        next(error);
    }
};

/** PUT /settings */
exports.update = async (req, res, next) => {
    try {
        res.json(toClient(await gravarConfiguracoes({ estoqueBaixoGeral: req.body.lowStockDefault })));
    } catch (error) {
        next(error);
    }
};
