const crypto = require('crypto');
const User = require('../models/User');
const bcrypt = require('bcryptjs');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Sector = require('../models/Sector');
const Supplier = require('../models/Supplier');
const Order = require('../models/Order');
const ProductEntry = require('../models/ProductEntry');
const { logAudit } = require('../services/auditLogger');

const exportData = async (req, res, next) => {
    try {
        // Nunca inclui o hash de senha: este JSON é baixado como arquivo de
        // backup e pode circular fora do banco de dados com proteção mais fraca.
        const data = {
            users: await User.find(),
            products: await Product.find(),
            categories: await Category.find(),
            sectors: await Sector.find(),
            suppliers: await Supplier.find(),
            orders: await Order.find(),
            productEntries: await ProductEntry.find(),
        };
        res.json(data);
        // Exportar é sensível (extrai todos os dados do sistema) — vale
        // registrar sempre quem baixou um backup completo e quando.
        logAudit({ req, action: 'admin.export' });
    } catch (error) {
        next(error);
    }
};

// Insere um lote de documentos sem abortar tudo ao primeiro erro: um backup
// antigo pode ter registros que violam uma constraint criada depois (ex:
// nomes de produto duplicados após a introdução do índice único parcial).
// Com `ordered: false`, o Mongo tenta inserir todos e só reporta os que
// falharam, em vez de travar a coleção inteira num único documento ruim.
const insertResilient = async (Model, label, docs) => {
    if (!docs.length) {
        return { collection: label, inserted: 0, failed: 0, errors: [] };
    }

    try {
        const result = await Model.insertMany(docs, { ordered: false });
        return { collection: label, inserted: result.length, failed: 0, errors: [] };
    } catch (error) {
        // MongoBulkWriteError: documentos inseridos com sucesso ficam em
        // `insertedDocs`/`result.insertedCount`; os que falharam, em `writeErrors`.
        const writeErrors = error.writeErrors || [];
        const inserted = typeof error.result?.insertedCount === 'number'
            ? error.result.insertedCount
            : Math.max(0, docs.length - writeErrors.length);

        const errors = writeErrors.length > 0
            ? writeErrors.map((we) => {
                const doc = docs[we.index];
                const identifier = doc?.name || doc?.username || doc?.tagNumber || doc?.id || `índice ${we.index}`;
                return `${identifier}: ${we.errmsg || we.err?.errmsg || 'erro ao inserir'}`;
            })
            : [error.message];

        return { collection: label, inserted, failed: docs.length - inserted, errors };
    }
};

const importData = async (req, res, next) => {
    try {
        const { users, products, categories, sectors, suppliers, orders, productEntries } = req.body;

        // Função para restaurar o _id original do backup, pois no JSON ele vem como 'id'
        const restoreId = (arr) => (arr || []).map(item => {
            const doc = { ...item };
            if (doc.id) {
                doc._id = doc.id;
                delete doc.id; // Opcional, mas limpa o objeto
            }
            return doc;
        });

        // Limpa todas as coleções
        await Promise.all([
            User.deleteMany(),
            Product.deleteMany(),
            Category.deleteMany(),
            Sector.deleteMany(),
            Supplier.deleteMany(),
            Order.deleteMany(),
            ProductEntry.deleteMany(),
        ]);

        // O export não inclui hash de senha (por segurança), então todo usuário
        // restaurado precisa de uma senha nova. Gera uma senha aleatória por
        // usuário (nunca um valor fixo/adivinhável) e devolve a lista para o
        // administrador repassar com segurança a cada pessoa.
        const generatedPasswords = [];
        const usersWithPasswords = await Promise.all(restoreId(users).map(async (u) => {
            if (u.password) {
                return u;
            }
            const tempPassword = crypto.randomBytes(9).toString('base64url');
            generatedPasswords.push({ username: u.username, temporaryPassword: tempPassword });
            return { ...u, password: await bcrypt.hash(tempPassword, 10) };
        }));

        // Cada coleção é restaurada de forma independente e tolerante a falhas:
        // um problema num registro (ex: nome de produto duplicado) não deve
        // impedir o restante do backup de ser importado.
        const [
            usersResult,
            categoriesResult,
            sectorsResult,
            suppliersResult,
            productsResult,
            ordersResult,
            productEntriesResult,
        ] = await Promise.all([
            insertResilient(User, 'users', usersWithPasswords),
            insertResilient(Category, 'categories', restoreId(categories)),
            insertResilient(Sector, 'sectors', restoreId(sectors)),
            insertResilient(Supplier, 'suppliers', restoreId(suppliers)),
            insertResilient(Product, 'products', restoreId(products)),
            insertResilient(Order, 'orders', restoreId(orders)),
            insertResilient(ProductEntry, 'productEntries', restoreId(productEntries)),
        ]);

        const results = [usersResult, categoriesResult, sectorsResult, suppliersResult, productsResult, ordersResult, productEntriesResult];
        const totalFailed = results.reduce((sum, r) => sum + r.failed, 0);

        res.json({
            message: totalFailed > 0
                ? 'Importação concluída com pendências: alguns registros não puderam ser restaurados (veja os detalhes).'
                : 'Dados importados com sucesso. O estado do servidor foi atualizado.',
            results,
            ...(generatedPasswords.length > 0 && {
                generatedPasswords,
                warning: 'Os usuários acima não tinham senha no backup e receberam senhas temporárias. Repasse-as com segurança e peça a troca no próximo login.',
            }),
        });
        // Restaurar um backup apaga e recria todo o banco — é a ação mais
        // destrutiva do sistema, então o log de auditoria aqui é essencial.
        logAudit({
            req,
            action: 'admin.import',
            details: {
                totalFailed,
                usersWithGeneratedPassword: generatedPasswords.length,
                counts: results.map(r => ({ collection: r.collection, inserted: r.inserted, failed: r.failed })),
            },
        });
    } catch (error) {
        next(error);
    }
};


module.exports = { exportData, importData };