const mongoose = require('mongoose');

const orderReturnItemSchema = new mongoose.Schema({
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    quantity: { type: Number, required: true, min: 0.01 },
}, { _id: false });

const orderReturnSchema = new mongoose.Schema({
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true },
    items: [orderReturnItemSchema],
    reason: { type: String, required: true },
    returnedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });

// Transforma o _id para id no output JSON
orderReturnSchema.set('toJSON', {
    transform: (document, returnedObject) => {
        returnedObject.id = returnedObject._id.toString();
        delete returnedObject._id;
        delete returnedObject.__v;
    }
});

const OrderReturn = mongoose.model('OrderReturn', orderReturnSchema);

module.exports = OrderReturn;
