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
        const data = {
            users: await User.find().select('+password'),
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

        // Insere os novos dados
        const defaultPasswordHash = await bcrypt.hash('123', 10);
        
        // Garante que todos os usuários tenham uma senha para evitar erro de validação (ex: caso venham de um backup sem senha)
        const usersWithPasswords = restoreId(users).map(u => ({
            ...u,
            password: u.password || defaultPasswordHash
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

        res.json({ message: 'Dados importados com sucesso. O estado do servidor foi atualizado.' });
    } catch (error) {
        next(error);
    }
};


module.exports = { exportData, importData };