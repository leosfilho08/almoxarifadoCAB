const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema({
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    quantity: { type: Number, required: true, min: 0.01 },
}, { _id: false });

const orderSchema = new mongoose.Schema({
    sectorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Sector', required: true },
    items: [orderItemSchema],
    status: { 
        type: String, 
        enum: ['Pendente', 'Autorizado', 'Negado'], 
        default: 'Pendente' 
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    authorizedAt: { type: Date },
    // Data de referência do gasto/consumo, escolhida pelo admin no momento da
    // autorização — pode diferir de authorizedAt quando o material já havia
    // sido retirado presencialmente antes do pedido ser lançado no sistema.
    // Usada pelos relatórios e pelo dashboard para agrupar gastos por semana.
    effectiveDate: { type: Date },
    comments: { type: String, default: '' },
}, { timestamps: { createdAt: true, updatedAt: false } }); // Adiciona `createdAt` automaticamente


// Transforma o _id para id e remove campos desnecessários no output JSON
orderSchema.set('toJSON', {
    transform: (document, returnedObject) => {
        returnedObject.id = returnedObject._id.toString();
        delete returnedObject._id;
        delete returnedObject.__v;
    }
});

const Order = mongoose.model('Order', orderSchema);

module.exports = Order;