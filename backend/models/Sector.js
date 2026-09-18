const mongoose = require('mongoose');

const sectorSchema = new mongoose.Schema({
    name: { type: String, required: true, unique: true, trim: true },
    isActive: { type: Boolean, default: true, index: true },
});


const Sector = mongoose.model('Sector', sectorSchema);

module.exports = Sector;