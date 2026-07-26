const crypto = require('crypto');
const User = require('../models/User');
const bcrypt = require('bcryptjs');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Sector = require('../models/Sector');
const Supplier = require('../models/Supplier');
const Order = require('../models/Order');
const ProductEntry = require('../models/ProductEntry');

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
    } catch (error) {
        next(error);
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

        // Usar insertMany evita que o hook pre-save re-encripte as senhas do backup
        await User.insertMany(usersWithPasswords);
        
        // As outras coleções podem usar insertMany para melhor performance, mantendo os IDs originais
        await Promise.all([
            Category.insertMany(restoreId(categories)),
            Sector.insertMany(restoreId(sectors)),
            Supplier.insertMany(restoreId(suppliers)),
            Product.insertMany(restoreId(products)),
            Order.insertMany(restoreId(orders)),
            ProductEntry.insertMany(restoreId(productEntries))
        ]);

        res.json({
            message: 'Dados importados com sucesso. O estado do servidor foi atualizado.',
            ...(generatedPasswords.length > 0 && {
                generatedPasswords,
                warning: 'Os usuários acima não tinham senha no backup e receberam senhas temporárias. Repasse-as com segurança e peça a troca no próximo login.',
            }),
        });
    } catch (error) {
        next(error);
    }
};


module.exports = { exportData, importData };