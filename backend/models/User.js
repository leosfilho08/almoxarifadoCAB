const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
    name: { type: String, required: true },
    username: { type: String, required: true, unique: true, lowercase: true },
    // Contato para avisos (pedido autorizado): opcionais
    email: { type: String, trim: true, lowercase: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    password: { type: String, required: true, select: false }, // `select: false` impede que a senha seja retornada em queries
    mustChangePassword: { type: Boolean, default: false },   // obriga a troca no próximo login
    // Setores de patrimônio sob responsabilidade do usuário ("Meus bens"): ele vê e pede movimentação dos bens deles
    patrimonySectors: [{ type: mongoose.Schema.Types.ObjectId, ref: 'PatrimonySector' }],
    role: { type: String, enum: require('../config/permissions').ROLES, default: 'Operador' },
});

// Middleware (hook) do Mongoose para criptografar a senha antes de salvar
userSchema.pre('save', async function(next) {
    // Só criptografa a senha se ela foi modificada (ou é nova)
    if (!this.isModified('password')) {
        return next();
    }
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
});

// Método para comparar a senha fornecida com a senha criptografada no banco
userSchema.methods.comparePassword = async function(enteredPassword) {
    return await bcrypt.compare(enteredPassword, this.password);
};



const User = mongoose.model('User', userSchema);

module.exports = User;