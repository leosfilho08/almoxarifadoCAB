// Ferramenta de recuperação de acesso: redefine a senha de um usuário
// existente diretamente no banco, para quando ninguém mais consegue logar
// (ex: depois de um restore de backup, que nunca traz hashes de senha — ver
// backend/controllers/adminController.js).
//
// Uso:
//   node reset-admin.js <username> <nova-senha>
//
// Nunca hardcoda usuário nem senha: antes, este script sempre resetava (ou
// criava) o usuário "admin" com a senha fixa "admin", o que é uma credencial
// pública (o arquivo é versionado no git) — qualquer um com acesso ao
// repositório conseguia essa senha.
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, 'backend/.env') });

const bcrypt = require('bcryptjs');
const connectDB = require('./backend/config/db');
const User = require('./backend/models/User');

const [, , username, newPassword] = process.argv;

if (!username || !newPassword) {
    console.error('Uso: node reset-admin.js <username> <nova-senha>');
    console.error('Ex:  node reset-admin.js admin "MinhaSenhaForte123!"');
    process.exit(1);
}

if (newPassword.length < 4) {
    console.error('A senha deve ter pelo menos 4 caracteres.');
    process.exit(1);
}

(async () => {
    try {
        await connectDB();

        const user = await User.findOne({ username: username.toLowerCase() });
        if (!user) {
            console.error(`Usuário "${username}" não encontrado. Nenhuma alteração foi feita.`);
            process.exit(1);
        }

        const hashed = await bcrypt.hash(newPassword, 10);
        // updateOne (não .save()) para não disparar o hook pre-save, que re-encriptaria o hash já pronto.
        await User.updateOne({ _id: user._id }, { $set: { password: hashed } });

        console.log(`Senha do usuário "${username}" (${user.role}) redefinida com sucesso.`);
        process.exit(0);
    } catch (err) {
        console.error('Erro ao redefinir senha:', err.message);
        process.exit(1);
    }
})();
