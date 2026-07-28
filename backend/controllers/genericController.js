const { logAudit } = require('../services/auditLogger');

// Factory function para criar um controller CRUD genérico
const createGenericController = (Model, populateOptions = '') => ({

    // GET /
    getAll: async (req, res, next) => {
        try {
            // Retorna apenas documentos ativos (ou que não tenham o campo isActive ainda)
            const documents = await Model.find({ isActive: { $ne: false } }).populate(populateOptions);
            res.json(documents);
        } catch (error) {
            next(error);
        }
    },

    // GET /:id
    getById: async (req, res, next) => {
        try {
            const document = await Model.findOne({ _id: req.params.id, isActive: { $ne: false } }).populate(populateOptions);
            if (!document) {
                return res.status(404).json({ message: 'Documento não encontrado ou inativo.' });
            }
            res.json(document);
        } catch (error) {
            next(error);
        }
    },

    // POST /
    create: async (req, res, next) => {
        try {
            const document = await Model.create(req.body);
            res.status(201).json(document);
            // Não loga req.body (pode conter campos sensíveis, ex: senha) — só o
            // que foi criado e por quem.
            logAudit({ req, action: `${Model.modelName.toLowerCase()}.create`, entity: Model.modelName, entityId: document._id });
        } catch (error) {
            next(error);
        }
    },

    // PUT /:id
    update: async (req, res, next) => {
        try {
            const document = await Model.findByIdAndUpdate(req.params.id, req.body, {
                new: true, // Retorna o documento atualizado
                runValidators: true, // Roda as validações do schema na atualização
            });
            if (!document) {
                return res.status(404).json({ message: 'Documento não encontrado.' });
            }
            res.json(document);
            logAudit({ req, action: `${Model.modelName.toLowerCase()}.update`, entity: Model.modelName, entityId: document._id });
        } catch (error) {
            next(error);
        }
    },

    // DELETE /:id
    remove: async (req, res, next) => {
        try {
            const document = await Model.findByIdAndDelete(req.params.id);
            if (!document) {
                return res.status(404).json({ message: 'Documento não encontrado.' });
            }
            res.status(204).send(); // No Content
            logAudit({ req, action: `${Model.modelName.toLowerCase()}.delete`, entity: Model.modelName, entityId: document._id });
        } catch (error) {
            next(error);
        }
    },
});

module.exports = createGenericController;
