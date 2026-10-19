const Setting = require('../models/Setting');

const ID = 'app';

/** Configurações atuais (cria o documento com os valores padrão na primeira leitura). */
const load = async () => {
    const doc = await Setting.findById(ID).lean();
    if (doc) return doc;
    return (await Setting.create({ _id: ID })).toObject();
};

const toClient = ({ _id, ...rest }) => rest;

/** GET /settings */
exports.get = async (req, res, next) => {
    try {
        res.json(toClient(await load()));
    } catch (error) {
        next(error);
    }
};

/** PUT /settings — só os campos enviados são alterados. */
exports.update = async (req, res, next) => {
    try {
        const update = {};
        if (req.body.lowStockDefault !== undefined) update.lowStockDefault = Number(req.body.lowStockDefault);
        const doc = await Setting.findByIdAndUpdate(ID, { $set: update }, { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }).lean();
        res.json(toClient(doc));
    } catch (error) {
        next(error);
    }
};
