const User = require('../models/User');
const { INITIAL_USERS } = require('./initialData');

/**
 * Cria APENAS os usuários iniciais (admin/admin e operador/123) quando o banco está vazio.
 * Não cria produtos/categorias de exemplo para não misturar com os dados reais restaurados.
 * Desative com SEED_ON_EMPTY=false no .env.
 */
const seedDatabase = async () => {
    try {
        if (String(process.env.SEED_ON_EMPTY || 'true').toLowerCase() === 'false') return;
        const userCount = await User.countDocuments();
        if (userCount > 0) return;

        console.log('Banco de dados vazio: criando usuários iniciais (admin/admin e operador/123).');
        console.log('  Dica: para restaurar um backup, rode "npm run restore -- <pasta-do-backup> --replace".');
        await User.create(INITIAL_USERS);
    } catch (error) {
        console.error('Erro ao executar o seeder:', error.message);
    }
};

module.exports = { seedDatabase };
