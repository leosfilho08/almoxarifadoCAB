/**
 * Motor único de relatórios.
 *
 * Todos os relatórios de estoque (inventário contábil, Kardex, consumo por setor)
 * usam as MESMAS regras, num só lugar:
 *   - entradas: notas fiscais, com a compra fracionada convertida (339 g = 0,339 kg);
 *   - saídas: só o que saiu de fato do estoque (entregue; pedidos antigos: autorização);
 *   - devoluções: saída negativa, na data da devolução;
 *   - ajustes de inventário: movimento próprio, na data da conciliação;
 *   - custo médio ponderado das entradas até a data de referência.
 * Antes, parte disso era calculado no navegador, com regras duplicadas que divergiam.
 */
const Product = require('../models/Product');
const ProductEntry = require('../models/ProductEntry');
const Order = require('../models/Order');
const StockCount = require('../models/StockCount');
const Sector = require('../models/Sector');
const { perPack, isFractionable } = require('./stock');
const { rotuloDocumento } = require('./compraRapida');

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const round3 = (n) => Math.round((Number(n) || 0) * 1000) / 1000;
const idDe = (v) => String(v?._id || v || '');
const curto = (id) => String(id).slice(-6).toUpperCase();

/** Converte uma quantidade para a unidade de estoque. */
const emEmbalagens = (p, quantidade, unitType) =>
    (unitType === 'fraction' && isFractionable(p) ? quantidade / perPack(p) : quantidade);

/** Saldo atual em unidades de estoque (embalagens + avulsas). */
const saldoAtual = (p) => (p.quantity || 0) + (isFractionable(p) ? (p.looseQuantity || 0) / perPack(p) : 0);

/**
 * Carrega e organiza todos os movimentos por produto.
 * Movimento: { date, tipo, qty (+ entra / − sai, em embalagens), price, doc, who, sectorId, raw, unitType }
 */
const carregarMovimentos = async ({ categoryId } = {}) => {
    const filtroProduto = { isActive: { $ne: false } };
    if (categoryId) filtroProduto.category = categoryId;
    const [produtos, entradas, pedidos, contagens, setores] = await Promise.all([
        Product.find(categoryId ? { category: categoryId } : {})
            .select('name unit quantity looseQuantity fractionUnit unitsPerPack price category isActive reorderPoint')
            .populate('category', 'name').lean(),
        ProductEntry.find({}).select('items issueDate invoiceNumber supplierId consumo compraRapida').populate('supplierId', 'name tradeName').lean(),
        Order.find({ status: 'Autorizado' }).select('number items returns sectorId stockMode stockReleasedAt authorizedAt createdAt').lean(),
        StockCount.find({ status: 'Conciliado' }).select('name items closedAt closedBy').populate('closedBy', 'name').lean(),
        Sector.find({}).select('name').lean(),
    ]);
    const porId = new Map(produtos.map((p) => [String(p._id), p]));
    const nomeSetor = new Map(setores.map((s) => [String(s._id), s.name]));
    const mov = new Map();
    const add = (id, m) => { if (!porId.has(id)) return; if (!mov.has(id)) mov.set(id, []); mov.get(id).push(m); };

    for (const e of entradas) {
        const fornecedor = e.supplierId?.tradeName || e.supplierId?.name || 'N/D';
        for (const i of e.items || []) {
            const id = idDe(i.productId); const p = porId.get(id); if (!p) continue;
            const unitType = i.unitType || 'pack';
            add(id, { date: new Date(e.issueDate), tipo: 'ENTRADA', qty: emEmbalagens(p, i.quantity, unitType), price: i.price || 0,
                doc: rotuloDocumento(e), who: fornecedor, raw: i.quantity, unitType });
            // "Uso e consumo": a compra entra e sai no mesmo ato; o saldo não muda e a saída fica ligada ao setor
            if (i.destino === 'consumo') {
                const dataSaida = new Date(Math.max(new Date(e.consumo?.data || e.issueDate).getTime(), new Date(e.issueDate).getTime()));
                const setorId = idDe(e.consumo?.sectorId);
                add(id, { date: dataSaida, tipo: 'CONSUMO DIRETO', qty: -emEmbalagens(p, i.quantity, unitType), price: 0,
                    doc: rotuloDocumento(e), who: nomeSetor.get(setorId) || 'Setor removido', sectorId: setorId, entryId: String(e._id),
                    responsavel: e.consumo?.responsavel || '', raw: i.quantity, unitType });
            }
        }
    }
    for (const o of pedidos) {
        const setor = nomeSetor.get(idDe(o.sectorId)) || 'N/D';
        const saiu = !(o.stockMode === 'reserva' && !o.stockReleasedAt);   // reservado ainda está na prateleira
        if (saiu) {
            const data = new Date(o.stockReleasedAt || o.authorizedAt || o.createdAt);
            for (const i of o.items || []) {
                const id = idDe(i.productId); const p = porId.get(id); if (!p) continue;
                const unitType = i.unitType || 'pack';
                add(id, { date: data, tipo: 'SAÍDA', qty: -emEmbalagens(p, i.quantity, unitType), price: 0,
                    doc: `PED #${o.number || curto(o._id)}`, who: setor, sectorId: idDe(o.sectorId), orderId: String(o._id), raw: i.quantity, unitType });
            }
        }
        for (const r of o.returns || []) {
            for (const i of r.items || []) {
                const id = idDe(i.productId); const p = porId.get(id); if (!p) continue;
                const unitType = i.unitType || 'pack';
                add(id, { date: new Date(r.returnedAt), tipo: 'DEVOLUÇÃO', qty: emEmbalagens(p, i.quantity, unitType), price: 0,
                    doc: `DEV #${o.number || curto(o._id)}`, who: setor, sectorId: idDe(o.sectorId), orderId: String(o._id), raw: i.quantity, unitType });
            }
        }
    }
    for (const c of contagens) {
        for (const i of c.items || []) {
            if (!i.appliedAt) continue;
            const id = idDe(i.productId); const p = porId.get(id); if (!p) continue;
            const tamanho = perPack(p);
            const antes = (i.expectedQuantity || 0) * tamanho + (i.expectedLoose || 0);
            const depois = (i.appliedQuantity || 0) * tamanho + (i.appliedLoose || 0);
            if (antes === depois) continue;
            add(id, { date: new Date(i.appliedAt || c.closedAt), tipo: 'AJUSTE INVENT.', qty: (depois - antes) / tamanho, price: 0,
                doc: `INV ${c.name}`, who: c.closedBy?.name || 'Inventário', raw: depois - antes, unitType: 'fraction' });
        }
    }
    for (const lista of mov.values()) lista.sort((a, b) => a.date - b.date);
    return { produtos, porId, mov, nomeSetor };
};

/** Custo médio ponderado das entradas até a data (em R$ por unidade de estoque). */
const custoMedio = (lista, ate, precoPadrao) => {
    let q = 0; let v = 0;
    for (const m of lista) if (m.tipo === 'ENTRADA' && m.date <= ate) { q += m.qty; v += m.qty * m.price; }
    return q > 0 ? v / q : precoPadrao || 0;
};

/** Faixas de datas: período único ou um bloco por mês. */
const faixasDoPeriodo = (inicio, fim, detalhamento) => {
    if (detalhamento !== 'month') return [{ rotulo: `${inicio.toLocaleDateString('pt-BR')} a ${fim.toLocaleDateString('pt-BR')}`, de: inicio, ate: fim }];
    const faixas = [];
    const cursor = new Date(inicio.getFullYear(), inicio.getMonth(), 1);
    while (cursor <= fim) {
        const fimMes = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0, 23, 59, 59, 999);
        faixas.push({
            rotulo: `${String(cursor.getMonth() + 1).padStart(2, '0')}/${cursor.getFullYear()}`,
            de: new Date(Math.max(cursor.getTime(), inicio.getTime())),
            ate: new Date(Math.min(fimMes.getTime(), fim.getTime())),
        });
        cursor.setMonth(cursor.getMonth() + 1);
    }
    return faixas;
};

/** Inventário contábil: saldo anterior, entradas, saídas, ajustes, saldo final e valor. */
/**
 * `notaFiscal`: 'all' (padrão) | 'com' (só itens com nota fiscal de entrada vinculada) | 'sem' (só os sem nota).
 * "Vinculada" = ao menos uma nota fiscal de entrada cita o produto (em qualquer data).
 */
const inventarioContabil = async ({ inicio, fim, categoryId, mostrar = 'stock', detalhamento = 'period', notaFiscal = 'all' }) => {
    const { produtos, mov } = await carregarMovimentos({ categoryId });
    const ativos = produtos.filter((p) => p.isActive !== false).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    const faixas = faixasDoPeriodo(inicio, fim, detalhamento);
    const blocos = [];
    for (const faixa of faixas) {
        const linhas = [];
        for (const p of ativos) {
            const lista = mov.get(String(p._id)) || [];
            // Números das notas fiscais que citam o produto (mais recentes primeiro, sem repetir)
            const notasNumeros = [...new Set(lista.filter((m) => m.tipo === 'ENTRADA').sort((a, b) => b.date - a.date).map((m) => m.doc.replace(/^NF /, '')))];
            const notas = notasNumeros.length;
            if ((notaFiscal === 'com' && !notas) || (notaFiscal === 'sem' && notas)) continue;
            const depois = lista.filter((m) => m.date > faixa.ate).reduce((s, m) => s + m.qty, 0);
            const saldoFinal = saldoAtual(p) - depois;
            const noPeriodo = lista.filter((m) => m.date >= faixa.de && m.date <= faixa.ate);
            const entradas = noPeriodo.filter((m) => m.tipo === 'ENTRADA').reduce((s, m) => s + m.qty, 0);
            const saidas = noPeriodo.filter((m) => m.tipo === 'SAÍDA' || m.tipo === 'DEVOLUÇÃO' || m.tipo === 'CONSUMO DIRETO').reduce((s, m) => s - m.qty, 0);
            const ajustes = noPeriodo.filter((m) => m.tipo === 'AJUSTE INVENT.').reduce((s, m) => s + m.qty, 0);
            const saldoAnterior = saldoFinal - entradas + saidas - ajustes;
            const custo = custoMedio(lista, faixa.ate, p.price);
            const ultima = noPeriodo.length ? noPeriodo[noPeriodo.length - 1].date : null;
            const linha = {
                productId: String(p._id), codigo: curto(p._id), nome: p.name, unidade: p.unit,
                fracao: isFractionable(p) ? `1 ${p.unit} = ${p.unitsPerPack} ${p.fractionUnit}` : '',
                categoria: p.category?.name || 'Sem categoria',
                saldoAnterior: round3(saldoAnterior), entradas: round3(entradas), saidas: round3(saidas), ajustes: round3(ajustes),
                saldoFinal: round3(saldoFinal), custoMedio: round2(custo), total: round2(saldoFinal * custo), ultimaMovimentacao: ultima, notas, notasNumeros,
            };
            const passa = mostrar === 'stock' ? linha.saldoFinal > 0
                : mostrar === 'zero' ? linha.saldoFinal <= 0
                    : mostrar === 'moved' ? (entradas !== 0 || saidas !== 0 || ajustes !== 0) : true;
            if (passa) linhas.push(linha);
        }
        blocos.push({ periodo: faixa.rotulo, de: faixa.de, ate: faixa.ate, linhas, valorEstoque: round2(linhas.reduce((s, l) => s + l.total, 0)) });
    }
    // O valor do estoque é uma foto: o total geral é o do ÚLTIMO bloco, nunca a soma dos meses
    return { blocos, valorFinal: blocos.length ? blocos[blocos.length - 1].valorEstoque : 0 };
};

/** Kardex: movimento a movimento, com saldo linha a linha. Aceita vários produtos ou uma categoria. */
const kardex = async ({ inicio, fim, productIds = [], categoryId }) => {
    const { produtos, mov } = await carregarMovimentos({ categoryId });
    const escolhidos = productIds.length ? produtos.filter((p) => productIds.includes(String(p._id))) : categoryId ? produtos.filter((p) => p.isActive !== false) : [];
    return escolhidos.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).map((p) => {
        const lista = mov.get(String(p._id)) || [];
        const depoisDoInicio = lista.filter((m) => m.date >= inicio).reduce((s, m) => s + m.qty, 0);
        let saldo = saldoAtual(p) - depoisDoInicio;                 // saldo na abertura do período
        const saldoInicial = round3(saldo);
        const linhas = lista.filter((m) => m.date >= inicio && m.date <= fim).map((m) => {
            saldo += m.qty;
            const fracionado = m.unitType === 'fraction' && isFractionable(p) && m.tipo !== 'AJUSTE INVENT.';
            return {
                data: m.date, tipo: m.tipo, documento: m.doc, origemDestino: m.who,
                entrada: m.qty > 0 ? round3(m.qty) : 0, saida: m.qty < 0 ? round3(-m.qty) : 0,
                detalhe: fracionado ? `${m.raw} ${p.fractionUnit}` : '', precoNF: m.tipo === 'ENTRADA' ? round2(m.price) : 0, saldo: round3(saldo),
            };
        });
        return { productId: String(p._id), nome: p.name, unidade: p.unit, saldoInicial, saldoFinal: round3(saldo), linhas };
    });
};

/** Consumo por setor no período (saídas menos devoluções), valorizado pelo custo médio. */
const consumoPorSetor = async ({ inicio, fim, categoryId }) => {
    const { produtos, mov, nomeSetor } = await carregarMovimentos({ categoryId });
    const porId = new Map(produtos.map((p) => [String(p._id), p]));
    const setores = new Map();
    for (const [id, lista] of mov) {
        const p = porId.get(id);
        const custo = custoMedio(lista, fim, p?.price);
        for (const m of lista) {
            if ((m.tipo !== 'SAÍDA' && m.tipo !== 'DEVOLUÇÃO' && m.tipo !== 'CONSUMO DIRETO') || m.date < inicio || m.date > fim) continue;
            const s = setores.get(m.sectorId) || { setorId: m.sectorId, setor: nomeSetor.get(m.sectorId) || 'Setor removido', pedidos: new Set(), diretos: new Set(), quantidade: 0, valor: 0, itens: new Map() };
            if (m.tipo === 'SAÍDA' && m.orderId) s.pedidos.add(m.orderId);
            if (m.tipo === 'CONSUMO DIRETO') s.diretos.add(m.entryId);
            s.quantidade += -m.qty;
            s.valor += -m.qty * custo;
            // Detalhe por produto (a soma de quantidades de unidades diferentes não diz nada; o detalhe sim)
            const it = s.itens.get(id) || { productId: id, nome: p?.name || 'Produto removido', unidade: p?.unit || '', quantidade: 0, valor: 0 };
            it.quantidade += -m.qty; it.valor += -m.qty * custo; s.itens.set(id, it);
            setores.set(m.sectorId, s);
        }
    }
    const linhas = [...setores.values()].map((s) => {
        const itens = [...s.itens.values()].map((i) => ({ ...i, quantidade: round3(i.quantidade), valor: round2(i.valor) }))
            .filter((i) => i.quantidade !== 0).sort((a, b) => b.valor - a.valor || b.quantidade - a.quantidade);
        return { ...s, pedidos: s.pedidos.size, consumoDireto: s.diretos.size, diretos: undefined, itens: itens.slice(0, 10), produtos: itens.length, quantidade: round3(s.quantidade), valor: round2(s.valor) };
    })
        .filter((s) => s.pedidos > 0 || s.consumoDireto > 0 || s.valor !== 0).sort((a, b) => b.valor - a.valor);
    const total = round2(linhas.reduce((s, l) => s + l.valor, 0));
    return { linhas: linhas.map((l) => ({ ...l, percentual: total ? round2((l.valor / total) * 100) : 0 })), total };
};

module.exports = { carregarMovimentos, inventarioContabil, kardex, consumoPorSetor, faixasDoPeriodo, custoMedio, emEmbalagens, saldoAtual };
