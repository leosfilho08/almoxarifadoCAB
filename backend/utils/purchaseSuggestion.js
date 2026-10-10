/**
 * Lista de compras sugerida.
 *
 * Para cada produto:
 *   consumo diário = o que saiu do estoque nos últimos N dias (entregas, já descontadas
 *                    as devoluções) ÷ N
 *   disponível     = físico − reservado (na unidade de estoque)
 *   precisa repor  = disponível ≤ ponto de reposição (do produto, ou o limite geral)
 *   comprar        = consumo diário × dias de cobertura − disponível  (mínimo: voltar ao ponto)
 *
 * É uma SUGESTÃO para apoiar a compra, não uma ordem: quem compra ajusta.
 */
const Product = require('../models/Product');
const Order = require('../models/Order');
const ProductEntry = require('../models/ProductEntry');
const { perPack, isFractionable } = require('./stock');

const round = (n, casas = 2) => Math.round(n * 10 ** casas) / 10 ** casas;

const sugerirCompras = async ({ diasCobertura = 30, janelaDias = 90, limiteGeral = 20, incluirTodos = false } = {}) => {
    const desde = new Date(Date.now() - janelaDias * 86400000);
    const [produtos, pedidos, entradas] = await Promise.all([
        Product.find({ isActive: { $ne: false } })
            .select('name description unit quantity looseQuantity reservedUnits fractionUnit unitsPerPack price reorderPoint category photo')
            .populate('category', 'name').lean(),
        // Saídas reais: pedidos entregues (ou antigos, baixados na aprovação) dentro da janela
        Order.find({ status: 'Autorizado', $or: [{ stockReleasedAt: { $gte: desde } }, { stockReleasedAt: null, authorizedAt: { $gte: desde } }] })
            .select('items returns stockMode stockReleasedAt authorizedAt').lean(),
        ProductEntry.find({}).select('items issueDate supplierId').populate('supplierId', 'name tradeName').sort({ issueDate: -1 }).lean(),
    ]);

    const porId = new Map(produtos.map((p) => [String(p._id), p]));
    const saidaEmEmbalagens = new Map();
    for (const o of pedidos) {
        if (o.stockMode === 'reserva' && !o.stockReleasedAt) continue;           // reservado não é consumo ainda
        for (const i of o.items || []) {
            const id = String(i.productId); const p = porId.get(id); if (!p) continue;
            const q = i.unitType === 'fraction' && isFractionable(p) ? i.quantity / perPack(p) : i.quantity;
            saidaEmEmbalagens.set(id, (saidaEmEmbalagens.get(id) || 0) + q);
        }
        for (const r of o.returns || []) for (const i of r.items || []) {
            const id = String(i.productId); const p = porId.get(id); if (!p) continue;
            const q = i.unitType === 'fraction' && isFractionable(p) ? i.quantity / perPack(p) : i.quantity;
            saidaEmEmbalagens.set(id, (saidaEmEmbalagens.get(id) || 0) - q);
        }
    }

    // Última compra de cada produto (fornecedor e preço) para ajudar a cotação
    const ultimaCompra = new Map();
    for (const e of entradas) for (const i of e.items || []) {
        const id = String(i.productId);
        if (!ultimaCompra.has(id)) ultimaCompra.set(id, { data: e.issueDate, fornecedor: e.supplierId?.tradeName || e.supplierId?.name || '', preco: i.price });
    }

    const linhas = [];
    for (const p of produtos) {
        const id = String(p._id);
        const tamanho = perPack(p);
        const fisico = (p.quantity || 0) + (isFractionable(p) ? (p.looseQuantity || 0) / tamanho : 0);
        const disponivel = Math.max(0, fisico - (p.reservedUnits || 0) / tamanho);
        const consumo = Math.max(0, saidaEmEmbalagens.get(id) || 0);
        const consumoDiario = consumo / janelaDias;
        const ponto = p.reorderPoint ?? limiteGeral;
        const precisa = disponivel <= ponto;
        if (!precisa && !incluirTodos) continue;

        const paraCobertura = consumoDiario * diasCobertura - disponivel;
        const paraVoltarAoPonto = ponto - disponivel + (ponto > 0 ? 1 : 0);
        const sugerido = Math.max(0, Math.ceil(Math.max(paraCobertura, paraVoltarAoPonto)));
        const compra = ultimaCompra.get(id);
        const preco = compra?.preco ?? p.price ?? 0;
        linhas.push({
            productId: id, name: p.name, description: p.description, unit: p.unit,
            category: p.category?.name || 'Sem categoria', thumbUrl: p.photo?.thumbUrl || '',
            disponivel: round(disponivel), reservado: round((p.reservedUnits || 0) / tamanho),
            pontoReposicao: ponto, pontoProprio: p.reorderPoint != null,
            consumoNoPeriodo: round(consumo), consumoDiario: round(consumoDiario, 3),
            diasRestantes: consumoDiario > 0 ? Math.floor(disponivel / consumoDiario) : null,
            sugerido, precoReferencia: round(preco), valorEstimado: round(sugerido * preco),
            ultimoFornecedor: compra?.fornecedor || '', ultimaCompra: compra?.data || null,
            urgente: disponivel <= 0 || (consumoDiario > 0 && disponivel / consumoDiario < 7),
        });
    }
    linhas.sort((a, b) => Number(b.urgente) - Number(a.urgente) || (a.diasRestantes ?? 9999) - (b.diasRestantes ?? 9999) || a.name.localeCompare(b.name, 'pt-BR'));
    return {
        parametros: { diasCobertura, janelaDias, limiteGeral },
        totalItens: linhas.length,
        valorTotal: round(linhas.reduce((s, l) => s + l.valorEstimado, 0)),
        linhas,
    };
};

module.exports = { sugerirCompras };
