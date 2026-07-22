const mongoose = require('mongoose');

const sectorSchema = new mongoose.Schema({
    name: { type: String, required: true, unique: true },
    isActive: { type: Boolean, default: true, index: true },
});

// Transforma o _id para id e remove campos desnecessários no output JSON
sectorSchema.set('toJSON', {
    transform: (document, returnedObject) => {
        returnedObject.id = returnedObject._id.toString();
        delete returnedObject._id;
        delete returnedObject.__v;
    }
});

const Sector = mongoose.model('Sector', sectorSchema);

module.exports = Sector;