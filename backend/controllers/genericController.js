const toClient = require('../utils/toClient');

/**
 * Factory de controller CRUD genérico.
 * Listagens usam `.lean()` (objetos puros, ~3-5x mais rápido que documentos Mongoose)
 * e são convertidas por `toClient` para o formato do frontend.
 *
 * @param {import('mongoose').Model} Model
 * @param {string|object|Array} populateOptions
 * @param {object} [opts] { sort }
 */
const createGenericController = (Model, populateOptions = '', opts = {}) => {
    const hasIsActive = !!Model.schema.path('isActive');
    const activeFilter = hasIsActive ? { isActive: { $ne: false } } : {};

    const withPopulate = (query) => (populateOptions && populateOptions.length ? query.populate(populateOptions) : query);

    return {
        getAll: async (req, res, next) => {
            try {
                let query = Model.find(activeFilter);
                if (opts.sort) query = query.sort(opts.sort);
                const documents = await withPopulate(query).lean();
                res.json(toClient(documents));
            } catch (error) {
                next(error);
            }
        },

        getById: async (req, res, next) => {
            try {
                const document = await withPopulate(Model.findOne({ _id: req.params.id, ...activeFilter })).lean();
                if (!document) {
                    return res.status(404).json({ message: 'Registro não encontrado ou inativo.' });
                }
                res.json(toClient(document));
            } catch (error) {
                next(error);
            }
        },

        create: async (req, res, next) => {
            try {
                const body = { ...req.body };
                delete body.id; delete body._id;
                const document = await Model.create(body);
                res.status(201).json(document);
            } catch (error) {
                next(error);
            }
        },

        update: async (req, res, next) => {
            try {
                const body = { ...req.body };
                delete body.id; delete body._id; delete body.createdAt; delete body.updatedAt;
                const document = await Model.findByIdAndUpdate(req.params.id, body, {
                    new: true,
                    runValidators: true,
                });
                if (!document) {
                    return res.status(404).json({ message: 'Registro não encontrado.' });
                }
                res.json(document);
            } catch (error) {
                next(error);
            }
        },

        remove: async (req, res, next) => {
            try {
                const document = await Model.findByIdAndDelete(req.params.id);
                if (!document) {
                    return res.status(404).json({ message: 'Registro não encontrado.' });
                }
                res.status(204).send();
            } catch (error) {
                next(error);
            }
        },
    };
};

module.exports = createGenericController;
