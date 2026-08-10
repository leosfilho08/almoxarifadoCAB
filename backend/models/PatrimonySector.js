const mongoose = require('mongoose');

const patrimonySectorSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'O nome do setor é obrigatório'],
        unique: true,
        trim: true
    },
    description: {
        type: String,
        trim: true
    },
    responsibleManager: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'PatrimonyResponsible',
        required: false
    },
    administrativeManager: {
        type: String,
        trim: true
    },
    environmentPhoto: {
        type: String
    },
    isActive: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true
});

// Transforma o _id para id e remove campos desnecessários no output JSON.
// Sem isso, qualquer lugar que popule este sub-documento (ex: User.patrimonySector,
// Patrimony.sector) recebe só _id, quebrando código que lê `.id` diretamente.
patrimonySectorSchema.set('toJSON', {
    transform: (document, returnedObject) => {
        returnedObject.id = returnedObject._id.toString();
        delete returnedObject._id;
        delete returnedObject.__v;
    }
});

module.exports = mongoose.model('PatrimonySector', patrimonySectorSchema);
