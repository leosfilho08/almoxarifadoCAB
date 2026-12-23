/**
 * Duplicados no catálogo: encontrar e mesclar.
 *
 * ENCONTRAR: agrupa produtos ativos com nome idêntico (ignorando acentos, maiúsculas e
 * pontuação) ou muito parecido. Pares marcados como "não são o mesmo produto" não voltam.
 *
 * MESCLAR: o produto escolhido fica; os outros deixam de existir no catálogo, mas a
 * história deles passa para o que fica — notas fiscais, pedidos, devoluções e contagens
 * passam a apontar para ele, e o estoque (físico e reservado) é somado. Nada se perde:
 * os relatórios continuam fechando, agora num produto só.
 */
const Product = require('../models/Product');
const ProductEntry = require('../models/ProductEntry');
const Order = require('../models/Order');
const ProductLot = require('../models/ProductLot');
const StockCount = require('../models/StockCount');
const { preparar, similaridade } = require('./similar');
const { perPack, isFractionable } = require('./stock');

const encontrarDuplicados = async ({ limite = 0.75 } = {}) => {
    const produtos = await Product.find({ isActive: { $ne: false } })
        .select('name description unit quantity looseQuantity reservedUnits fractionUnit unitsPerPack price category barcode photo distinctFrom')
        .populate('category', 'name').lean();
    const prep = produtos.map((p) => ({ p, k: preparar(`${p.name}`) }));
    // Índice por palavra: só compara produtos que têm ao menos uma palavra em comum (rápido com milhares)
    const porPalavra = new Map();
    prep.forEach((x, i) => { for (const w of x.k.ps) { if (!porPalavra.has(w)) porPalavra.set(w, []); porPalavra.get(w).push(i); } });
    const pai = prep.map((_, i) => i);
    const raiz = (i) => (pai[i] === i ? i : (pai[i] = raiz(pai[i])));
    const nota = new Map();
    const distintos = (a, b) => (a.distinctFrom || []).some((id) => String(id) === String(b._id)) || (b.distinctFrom || []).some((id) => String(id) === String(a._id));

    for (let i = 0; i < prep.length; i++) {
        const candidatos = new Set();
        for (const w of prep[i].k.ps) for (const j of porPalavra.get(w) || []) if (j > i) candidatos.add(j);
        // nomes idênticos sem palavras significativas também entram pela chave
        for (let j = i + 1; j < prep.length && !prep[i].k.ps.size; j++) if (prep[j].k.chave === prep[i].k.chave) candidatos.add(j);
        for (const j of candidatos) {
            const s = similaridade(prep[i].k, prep[j].k);
            if (s >= limite && !distintos(prep[i].p, prep[j].p)) {
                pai[raiz(j)] = raiz(i);
                nota.set(`${i}-${j}`, s);
            }
        }
    }
    const grupos = new Map();
    prep.forEach((x, i) => { const r = raiz(i); if (!grupos.has(r)) grupos.set(r, []); grupos.get(r).push(i); });

    // Quantas notas e pedidos usam cada produto (ajuda a escolher qual manter)
    const ids = prep.map((x) => x.p._id);
    const [usoNotas, usoPedidos] = await Promise.all([
        ProductEntry.aggregate([{ $unwind: '$items' }, { $match: { 'items.productId': { $in: ids } } }, { $group: { _id: '$items.productId', n: { $sum: 1 } } }]).catch(() => []),
        Order.aggregate([{ $unwind: '$items' }, { $match: { 'items.productId': { $in: ids } } }, { $group: { _id: '$items.productId', n: { $sum: 1 } } }]).catch(() => []),
    ]);
    const notas = new Map(usoNotas.map((u) => [String(u._id), u.n]));
    const pedidos = new Map(usoPedidos.map((u) => [String(u._id), u.n]));

    const resultado = [];
    for (const membros of grupos.values()) {
        if (membros.length < 2) continue;
        const itens = membros.map((i) => {
            const p = prep[i].p;
            return {
                id: String(p._id), name: p.name, description: p.description, unit: p.unit, category: p.category?.name || 'Sem categoria',
                quantity: p.quantity, looseQuantity: p.looseQuantity || 0, fractionUnit: p.fractionUnit || '', unitsPerPack: p.unitsPerPack || 1,
                price: p.price, barcode: p.barcode || '', thumbUrl: p.photo?.thumbUrl || '',
                usoNotas: notas.get(String(p._id)) || 0, usoPedidos: pedidos.get(String(p._id)) || 0,
            };
        }).sort((a, b) => (b.usoNotas + b.usoPedidos) - (a.usoNotas + a.usoPedidos));
        let maior = 0;
        for (let a = 0; a < membros.length; a++) for (let b = a + 1; b < membros.length; b++) {
            const [x, y] = [membros[a], membros[b]].sort((m, n) => m - n);
            maior = Math.max(maior, nota.get(`${x}-${y}`) || 0);
        }
        // Semelhança de cada um com o principal (o mais usado): a tela só pré-marca para mesclar o que é praticamente igual
        const principal = preparar(itens[0].name);
        for (const it of itens) it.semelhanca = it === itens[0] ? 1 : similaridade(principal, preparar(it.name));
        const chaves = itens.map((i) => preparar(i.name).chave);
        const nomes = new Set(chaves);
        resultado.push({
            identicos: nomes.size === 1, temIdenticos: nomes.size < chaves.length, semelhanca: maior,
            mesmaUnidade: new Set(itens.map((i) => `${i.unit}|${i.unitsPerPack}`)).size === 1, produtos: itens,
        });
    }
    return resultado.sort((a, b) => Number(b.identicos) - Number(a.identicos) || b.semelhanca - a.semelhanca);
};

const trocarReferencias = (lista, de, para) => {
    let mudou = false;
    for (const i of lista || []) if (String(i.productId) === de) { i.productId = para; mudou = true; }
    return mudou;
};

/** Mescla `mesclarIds` em `manterId`. */
const mesclar = async ({ manterId, mesclarIds }) => {
    const ids = [...new Set(mesclarIds.map(String))].filter((id) => id !== String(manterId));
    if (!ids.length) throw Object.assign(new Error('Escolha ao menos um produto para mesclar.'), { statusCode: 400 });
    const [manter, outros] = await Promise.all([Product.findById(manterId), Product.find({ _id: { $in: ids } })]);
    if (!manter || outros.length !== ids.length) throw Object.assign(new Error('Produto não encontrado.'), { statusCode: 404 });

    const tamanho = perPack(manter);
    const incompativeis = outros.filter((o) => perPack(o) !== tamanho || (o.unit || '') !== (manter.unit || ''));
    if (incompativeis.length) {
        throw Object.assign(new Error(`Unidades diferentes: "${manter.name}" está em ${manter.unit}${tamanho > 1 ? ` (1 = ${tamanho} ${manter.fractionUnit})` : ''}, mas ${incompativeis.map((o) => `"${o.name}" está em ${o.unit}${perPack(o) > 1 ? ` (1 = ${perPack(o)} ${o.fractionUnit})` : ''}`).join('; ')}. Padronize as unidades antes de mesclar, para o estoque não ficar errado.`), { statusCode: 400 });
    }
    const abertas = await StockCount.countDocuments({ status: 'Em contagem', 'items.productId': { $in: [manter._id, ...outros.map((o) => o._id)] } });
    if (abertas) throw Object.assign(new Error('Há uma contagem de inventário em andamento com esses produtos. Concilie ou cancele a contagem antes de mesclar.'), { statusCode: 400 });

    // 1) Estoque: soma físico (em unidades básicas) e reservado
    const base = (p) => (p.quantity || 0) * tamanho + (isFractionable(p) ? p.looseQuantity || 0 : 0);
    const total = base(manter) + outros.reduce((s, o) => s + base(o), 0);
    manter.quantity = Math.floor(total / tamanho);
    if (isFractionable(manter)) manter.looseQuantity = total - manter.quantity * tamanho;
    manter.reservedUnits = (manter.reservedUnits || 0) + outros.reduce((s, o) => s + (o.reservedUnits || 0), 0);
    // Aproveita o que o mantido não tem: foto, código de barras, ponto de reposição, descrição
    for (const o of outros) {
        if (!manter.photo?.url && o.photo?.url) manter.photo = o.photo;
        if (!manter.barcode && o.barcode) manter.barcode = o.barcode;
        if (manter.reorderPoint == null && o.reorderPoint != null) manter.reorderPoint = o.reorderPoint;
        if ((!manter.description || manter.description === manter.name) && o.description) manter.description = o.description;
    }

    // 2) Histórico: notas, pedidos (itens e devoluções) e contagens passam a apontar para o mantido
    const para = manter._id; let docs = 0;
    for (const o of outros) {
        const de = String(o._id);
        for (const e of await ProductEntry.find({ 'items.productId': o._id })) { if (trocarReferencias(e.items, de, para)) { e.markModified('items'); await e.save({ validateBeforeSave: false }); docs++; } }
        for (const ped of await Order.find({ $or: [{ 'items.productId': o._id }, { 'returns.items.productId': o._id }] })) {
            let m = trocarReferencias(ped.items, de, para);
            for (const r of ped.returns || []) m = trocarReferencias(r.items, de, para) || m;
            if (m) { ped.markModified('items'); ped.markModified('returns'); await ped.save({ validateBeforeSave: false }); docs++; }
        }
        for (const c of await StockCount.find({ 'items.productId': o._id })) { if (trocarReferencias(c.items, de, para)) { c.markModified('items'); await c.save({ validateBeforeSave: false }); docs++; } }
    }
    await manter.save();
    await ProductLot.updateMany({ productId: { $in: outros.map((o) => o._id) } }, { $set: { productId: para } });   // validades vão junto
    const notasVinculadas = await ProductEntry.countDocuments({ 'items.productId': para });

    // 3) Os mesclados saem do catálogo (ficam registrados como "mesclado em", sem estoque)
    await Product.updateMany({ _id: { $in: outros.map((o) => o._id) } }, {
        $set: { isActive: false, mergedInto: para, quantity: 0, looseQuantity: 0, reservedUnits: 0, 'photo.url': '', 'photo.thumbUrl': '' },
    });
    return { mantido: manter.name, mesclados: outros.map((o) => o.name), documentosAtualizados: docs, notasVinculadas, estoqueFinal: { quantity: manter.quantity, looseQuantity: manter.looseQuantity || 0 } };
};

module.exports = { encontrarDuplicados, mesclar };
