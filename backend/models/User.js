const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
    name: { type: String, required: true },
    username: { type: String, required: true, unique: true, lowercase: true },
    password: { type: String, required: true, select: false }, // `select: false` impede que a senha seja retornada em queries
    role: { type: String, enum: ['Admin', 'Operador'], default: 'Operador' },
    email: { type: String, trim: true, lowercase: true },
    // Setor de patrimônio ao qual o usuário (tipicamente um Operador) está
    // vinculado — define quais patrimônios ele enxerga e pode gerenciar na
    // tela de Patrimônios. Admin não é restrito por este campo.
    patrimonySector: { type: mongoose.Schema.Types.ObjectId, ref: 'PatrimonySector', default: null },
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

// Transforma o _id para id e remove campos desnecessários no output JSON
userSchema.set('toJSON', {
    transform: (document, returnedObject) => {
        returnedObject.id = returnedObject._id.toString();
        delete returnedObject._id;
        delete returnedObject.__v;
        delete returnedObject.password; // Garante que o hash da senha nunca seja exposto
    }
});


const User = mongoose.model('User', userSchema);

module.exports = User;