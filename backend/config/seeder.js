const User = require('../models/User');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Sector = require('../models/Sector');
const Supplier = require('../models/Supplier');

const { INITIAL_USERS, INITIAL_CATEGORIES, INITIAL_PRODUCTS, INITIAL_SECTORS, INITIAL_SUPPLIERS } = require('./initialData');

const seedDatabase = async () => {
    try {
        // Verifica se já existem usuários para não popular novamente
        const userCount = await User.countDocuments();
        if (userCount > 0) {
            console.log('Banco de dados já populado. Seeder não será executado.');
            return;
        }

        console.log('Banco de dados vazio, executando o seeder...');

        // Limpa coleções (opcional, mas bom para um reset limpo)
        await User.deleteMany();
        await Product.deleteMany();
        await Category.deleteMany();
        await Sector.deleteMany();
        await Supplier.deleteMany();

        // Insere os dados
        const createdCategories = await Category.insertMany(INITIAL_CATEGORIES);
        console.log(`${createdCategories.length} categorias criadas.`);
        
        // Mapeia nomes de categorias para IDs
        const categoryMap = createdCategories.reduce((acc, cat) => {
            acc[cat.name] = cat._id;
            return acc;
        }, {});

        const productsWithCategoryIds = INITIAL_PRODUCTS.map(product => ({
            ...product,
            category: categoryMap[product.category]
        }));
        
        // FIX: Use User.create() instead of User.insertMany() to trigger the 'pre-save' password hashing middleware.
        await User.create(INITIAL_USERS);
        await Product.insertMany(productsWithCategoryIds);
        await Sector.insertMany(INITIAL_SECTORS);
        await Supplier.insertMany(INITIAL_SUPPLIERS);

        console.log('Seeder executado com sucesso!');

    } catch (error) {
        console.error('Erro ao executar o seeder:', error);
        process.exit(1);
    }
};

module.exports = { seedDatabase };