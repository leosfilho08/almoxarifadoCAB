const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema({
    name: { type: String, required: true, unique: true, trim: true },
    isActive: { type: Boolean, default: true, index: true },
});


const Category = mongoose.model('Category', categorySchema);

module.exports = Category;