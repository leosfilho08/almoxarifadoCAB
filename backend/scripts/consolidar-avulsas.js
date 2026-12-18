/**
 * Conserta o estoque de produtos com retirada fracionada que ficaram com avulsas "sobrando" (ex.: 20 cubos soltos de um kit de 20)
 * por devoluções feitas antes da correção. Junta as avulsas em embalagens fechadas; o total de unidades não muda.
 *
 *   npm run consolidar-avulsas            → só mostra o que mudaria
 *   npm run consolidar-avulsas -- --aplicar → grava
 */
const { connectDB, mongoose } = require('./_bootstrap');
const Product = require('../models/Product');
const { consolidarAvulsas } = require('../utils/stock');

(async () => {
    await connectDB();
    const aplicar = process.argv.includes('--aplicar');
    const produtos = await Product.find({ fractionUnit: { $nin: [null, ''] }, unitsPerPack: { $gt: 1 }, looseQuantity: { $gt: 0 } }).lean();
    let n = 0;
    for (const p of produtos) {
        const novo = consolidarAvulsas(p);
        if (!novo) continue;
        n++;
        console.log(`${p.name}: ${p.quantity} ${p.unit} + ${p.looseQuantity} ${p.fractionUnit}  →  ${novo.quantity} ${p.unit} + ${novo.looseQuantity} ${p.fractionUnit}`);
        if (aplicar) await Product.updateOne({ _id: p._id, quantity: p.quantity, looseQuantity: p.looseQuantity }, { $set: novo });
    }
    console.log(n ? (aplicar ? `${n} produto(s) corrigido(s).` : `${n} produto(s) seriam corrigidos. Rode com --aplicar para gravar.`) : 'Nenhum produto com avulsas sobrando.');
    await mongoose.disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
