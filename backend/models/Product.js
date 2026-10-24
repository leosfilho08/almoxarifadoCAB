const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    quantity: { type: Number, required: true, min: 0, default: 0 },
    unit: { type: String, required: true },
    price: { type: Number, min: 0, default: 0 },
    // Retirada fracionada (ex.: unit "Pacote", fractionUnit "Folha", unitsPerPack 50)
    barcode: { type: String, trim: true, default: '' },
    // Duplicados: pares confirmados como produtos diferentes, e destino de uma mesclagem
    distinctFrom: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
    mergedInto: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    // ESTOQUE MÍNIMO: abaixo deste saldo (na unidade de estoque) o produto entra na lista de
    // compras. Vazio = usa o limite geral do sistema.
    reorderPoint: { type: Number, min: 0 },
    // ESTOQUE IDEAL: quanto se quer ter em casa depois da compra. Vazio = o sistema calcula
    // pelo consumo médio (dias de cobertura escolhidos na lista de compras).
    idealStock: { type: Number, min: 0 },
    // Foto (600×600) e miniatura (200×200), já processadas no navegador
    photo: {
        url: { type: String, default: '' },
        thumbUrl: { type: String, default: '' },
        source: { type: String, default: '' },          // manual | camera | codigo_de_barras
        sizeKB: { type: Number },
        updatedAt: { type: Date },
    }, // EAN/GTIN — permite lançar com leitor de código de barras
    fractionUnit: { type: String, trim: true, default: '' },
    unitsPerPack: { type: Number, min: 1, default: 1 },
    // Reservado para pedidos autorizados ainda não retirados (em unidades básicas).
    // Continua no saldo físico, mas não pode ser pedido por outro setor.
    reservedUnits: { type: Number, default: 0, min: 0 },
    looseQuantity: { type: Number, min: 0, default: 0 }, // frações avulsas de embalagens abertas
    isActive: { type: Boolean, default: true, index: true },
});

productSchema.index({ name: 'text', description: 'text' });
productSchema.index({ name: 1 });
productSchema.index({ category: 1 });
productSchema.index({ barcode: 1 });

module.exports = mongoose.model('Product', productSchema);
