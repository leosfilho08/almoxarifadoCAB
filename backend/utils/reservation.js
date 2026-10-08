/**
 * Reserva de estoque.
 *
 *   Autorizar  → RESERVA: a quantidade sai do "disponível", mas continua no saldo físico
 *                (está na prateleira esperando a retirada). Assim a contagem de inventário bate.
 *   Entregar   → BAIXA: sai do saldo físico e da reserva.
 *   Excluir    → LIBERA a reserva de um pedido autorizado que não foi retirado.
 *
 * Disponível para novos pedidos = saldo físico (em unidades básicas) − reservado.
 */
const Product = require('../models/Product');
const { perPack, totalUnits, simulateWithdrawal } = require('./stock');

/** Unidades básicas que um conjunto de itens representa (2 pacotes de 50 = 100 folhas). */
const unidadesDosItens = (produto, itens) =>
    itens.reduce((soma, i) => soma + (i.unitType === 'fraction' ? i.quantity : i.quantity * perPack(produto)), 0);

/** Disponível para pedir = físico − reservado. */
const disponivel = (produto) => Math.max(0, totalUnits(produto) - (produto.reservedUnits || 0));

/** Agrupa os itens do pedido por produto. */
const agrupar = (order) => {
    const mapa = new Map();
    for (const item of order.items || []) {
        const id = String(item.productId?._id || item.productId);
        if (!mapa.has(id)) mapa.set(id, []);
        mapa.get(id).push({ quantity: item.quantity, unitType: item.unitType || 'pack' });
    }
    return mapa;
};

const carregar = async (ids) => {
    const produtos = await Product.find({ _id: { $in: ids } })
        .select('name unit quantity looseQuantity fractionUnit unitsPerPack reservedUnits').lean();
    return new Map(produtos.map((p) => [String(p._id), p]));
};

const erro = (status, message) => Object.assign(new Error(message), { statusCode: status });

/**
 * Reserva os itens do pedido. Valida tudo antes e, se outra pessoa mexer no mesmo
 * produto ao mesmo tempo, desfaz o que já tinha reservado.
 */
const reservar = async (order) => {
    const grupos = agrupar(order);
    const produtos = await carregar([...grupos.keys()]);
    const plano = [];
    const faltas = [];
    for (const [id, itens] of grupos) {
        const p = produtos.get(id);
        if (!p) { faltas.push('Produto removido do cadastro'); continue; }
        const pedido = unidadesDosItens(p, itens);
        const livre = disponivel(p);
        if (pedido > livre) {
            const tamanho = perPack(p);
            const txt = tamanho > 1 ? `${Math.floor(livre / tamanho)} ${p.unit} + ${livre % tamanho} ${p.fractionUnit}` : `${livre} ${p.unit}`;
            faltas.push(`${p.name}: disponível ${txt}${p.reservedUnits ? ' (parte já reservada para outros pedidos)' : ''}`);
            continue;
        }
        plano.push({ p, unidades: pedido });
    }
    if (faltas.length) throw erro(400, `Estoque insuficiente: ${faltas.join('; ')}`);

    const feitos = [];
    for (const { p, unidades } of plano) {
        const atual = p.reservedUnits || 0;
        const r = await Product.updateOne(
            { _id: p._id, reservedUnits: atual === 0 ? { $in: [0, null] } : atual, quantity: p.quantity },
            { $inc: { reservedUnits: unidades } }
        );
        if (r.modifiedCount !== 1) {
            await Promise.all(feitos.map((f) => Product.updateOne({ _id: f.id }, { $inc: { reservedUnits: -f.unidades } })));
            throw erro(409, 'O estoque mudou durante a autorização. Atualize a tela e tente novamente.');
        }
        feitos.push({ id: p._id, unidades });
    }
    return feitos;
};

/** Libera a reserva (pedido autorizado excluído antes da retirada). */
const liberar = async (order) => {
    const grupos = agrupar(order);
    const produtos = await carregar([...grupos.keys()]);
    for (const [id, itens] of grupos) {
        const p = produtos.get(id);
        if (!p) continue;
        await Product.updateOne({ _id: p._id }, { $inc: { reservedUnits: -unidadesDosItens(p, itens) } });
    }
    await Product.updateMany({ reservedUnits: { $lt: 0 } }, { $set: { reservedUnits: 0 } });
};

/**
 * Baixa na entrega: tira do saldo físico (avulsas primeiro, como na retirada fracionada)
 * e desconta da reserva.
 */
const baixar = async (order) => {
    const grupos = agrupar(order);
    const produtos = await carregar([...grupos.keys()]);
    const plano = [];
    for (const [id, itens] of grupos) {
        const p = produtos.get(id);
        if (!p) continue;
        const sim = simulateWithdrawal(p, itens);
        if (!sim.ok) throw erro(400, `Não é possível entregar: ${sim.reason}. Confira o estoque físico (houve ajuste de inventário?).`);
        plano.push({ p, sim, unidades: unidadesDosItens(p, itens) });
    }
    const feitos = [];
    for (const { p, sim, unidades } of plano) {
        const loose = p.looseQuantity || 0;
        const r = await Product.updateOne(
            { _id: p._id, quantity: p.quantity, looseQuantity: loose === 0 ? { $in: [0, null] } : loose },
            { $set: { quantity: sim.quantity, looseQuantity: sim.looseQuantity }, $inc: { reservedUnits: -unidades } }
        );
        if (r.modifiedCount !== 1) {
            await Promise.all(feitos.map((f) => Product.updateOne({ _id: f.p._id }, { $set: { quantity: f.p.quantity, looseQuantity: f.p.looseQuantity || 0 }, $inc: { reservedUnits: f.unidades } })));
            throw erro(409, 'O estoque mudou durante a entrega. Atualize a tela e tente novamente.');
        }
        feitos.push({ p, unidades });
    }
    await Product.updateMany({ reservedUnits: { $lt: 0 } }, { $set: { reservedUnits: 0 } });
};

module.exports = { reservar, liberar, baixar, disponivel, unidadesDosItens };
