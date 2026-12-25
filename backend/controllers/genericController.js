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
const { registrarAuditoria, diferencas } = require('../utils/audit');

/** Nome legível da entidade para a trilha de auditoria. */
const NOMES = {
    Product: 'produto', Category: 'categoria', Supplier: 'fornecedor', Sector: 'setor', User: 'usuário',
    Patrimony: 'patrimônio', PatrimonySector: 'setor patrimonial', PatrimonyLocation: 'local', PatrimonyResponsible: 'responsável',
    PatrimonyMovement: 'movimentação', StorageLocation: 'local de armazenamento', ProductEntry: 'nota fiscal', Order: 'pedido',
};
const rotulo = (doc) => doc?.name || doc?.tagNumber || doc?.invoiceNumber || doc?.username || String(doc?._id || '');

const createGenericController = (Model, populateOptions = '', opts = {}) => {
    const entidade = NOMES[Model.modelName] || Model.modelName;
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
                registrarAuditoria(req, { acao: 'criar', entidade, entidadeId: document._id, descricao: `Cadastrou ${entidade} "${rotulo(document)}"` });
                res.status(201).json(document);
            } catch (error) {
                next(error);
            }
        },

        update: async (req, res, next) => {
            try {
                const body = { ...req.body };
                delete body.id; delete body._id; delete body.createdAt; delete body.updatedAt;
                const antes = await Model.findById(req.params.id).lean();
                const document = await Model.findByIdAndUpdate(req.params.id, body, {
                    returnDocument: 'after',
                    runValidators: true,
                });
                if (!document) {
                    return res.status(404).json({ message: 'Registro não encontrado.' });
                }
                const alteracoes = diferencas(antes, document.toObject ? document.toObject() : document);
                if (alteracoes) {
                    registrarAuditoria(req, {
                        acao: 'alterar', entidade, entidadeId: document._id, alteracoes,
                        descricao: `Alterou ${entidade} "${rotulo(document)}": ${Object.keys(alteracoes).join(', ')}`,
                    });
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
                registrarAuditoria(req, { acao: 'excluir', entidade, entidadeId: document._id, descricao: `Excluiu ${entidade} "${rotulo(document)}"` });
                res.status(204).send();
            } catch (error) {
                next(error);
            }
        },
    };
};

module.exports = createGenericController;
