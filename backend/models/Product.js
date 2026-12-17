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
    // APELIDOS: como o material é chamado no dia a dia (ex.: "pano de chão" para "saco alvejado"). Entram em todas as buscas.
    aliases: { type: [String], default: [] },
    // DETALHES para quem pede: marca, tamanho, cor, para que serve, o que vem na embalagem.
    details: { type: String, trim: true, maxlength: 800, default: '' },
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
        source: { type: String, default: '' },          // manual | camera | codigo_de_barras | internet
        credit: { type: String, default: '' },          // autor e licença quando a imagem veio da internet (Creative Commons)
        sizeKB: { type: Number },
        updatedAt: { type: Date },
    }, // EAN/GTIN — permite lançar com leitor de código de barras
    fractionUnit: { type: String, trim: true, default: '' },
    unitsPerPack: { type: Number, min: 1, default: 1 },
    // Reservado para pedidos autorizados ainda não retirados (em unidades básicas).
    // Continua no saldo físico, mas não pode ser pedido por outro setor.
    reservedUnits: { type: Number, default: 0, min: 0 },
    looseQuantity: { type: Number, min: 0, default: 0 }, // frações avulsas de embalagens abertas
    // Onde o item fica guardado (armário, prateleira...). Vazio = ainda sem localização.
    storageLocation: { type: mongoose.Schema.Types.ObjectId, ref: 'StorageLocation', default: null, index: true },
    isActive: { type: Boolean, default: true, index: true },
});

productSchema.index({ name: 'text', description: 'text' });
productSchema.index({ name: 1 });
productSchema.index({ category: 1 });
productSchema.index({ barcode: 1 });

module.exports = mongoose.model('Product', productSchema);
