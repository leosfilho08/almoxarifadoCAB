/**
 * Lista de compras sugerida.
 *
 * Para cada produto:
 *   consumo diário  = o que saiu do estoque nos últimos N dias (entregas, já descontadas
 *                     as devoluções) ÷ N
 *   disponível      = físico − reservado (na unidade de estoque)
 *   estoque mínimo  = do produto (reorderPoint); sem ele, o AUTOMÁTICO: consumo diário × prazo de
 *                     reposição (o quanto se gasta enquanto a compra não chega). Item sem mínimo
 *                     próprio e sem consumo na janela NÃO entra na lista (era o que lotava a
 *                     lista com "mínimo geral = 20"); o limite geral só vale se alguém ligar.
 *   estoque ideal   = do produto (idealStock) ou, se vazio, o consumo dos dias de cobertura
 *   precisa repor   = disponível ≤ estoque mínimo
 *   comprar         = estoque ideal − disponível (nunca menos que voltar ao mínimo)
 *
 * Cada linha traz também TODOS os fornecedores que já venderam aquele item (do histórico de
 * notas), para a tela agrupar a compra por fornecedor e gerar uma cotação por empresa.
 *
 * É uma SUGESTÃO para apoiar a compra, não uma ordem: quem compra ajusta.
 */
const Product = require('../models/Product');
const Order = require('../models/Order');
const ProductEntry = require('../models/ProductEntry');
const { perPack, isFractionable } = require('./stock');

const round = (n, casas = 2) => Math.round(n * 10 ** casas) / 10 ** casas;

/**
 * Decide se o produto precisa de reposição e por quê.
 *   motivo: 'proprio'  → tem estoque mínimo cadastrado
 *           'consumo'  → mínimo automático (consumo × prazo de reposição)
 *           'geral'    → só pelo limite geral (opcional, desligado por padrão)
 *           'sem_movimento' → sem mínimo e sem consumo: não há base para sugerir compra
 */
const classificarReposicao = ({ disponivel, consumoDiario = 0, reorderPoint = null, limiteGeral = 0, prazoDias = 15 }) => {
    if (reorderPoint != null) {
        return { minimo: reorderPoint, precisa: disponivel <= reorderPoint, motivo: 'proprio' };
    }
    const automatico = consumoDiario > 0 ? round(consumoDiario * prazoDias, 1) : 0;
    if (consumoDiario > 0 && limiteGeral <= automatico) {
        return { minimo: automatico, precisa: disponivel <= automatico, motivo: 'consumo' };
    }
    if (limiteGeral > 0) return { minimo: Math.max(limiteGeral, automatico), precisa: disponivel <= Math.max(limiteGeral, automatico), motivo: 'geral' };
    return { minimo: 0, precisa: false, motivo: 'sem_movimento' };
};

const sugerirCompras = async ({ diasCobertura = 30, janelaDias = 90, limiteGeral = 0, prazoDias = 15, incluirTodos = false } = {}) => {
    const desde = new Date(Date.now() - janelaDias * 86400000);
    const [produtos, pedidos, entradas] = await Promise.all([
        Product.find({ isActive: { $ne: false } })
            .select('name description aliases unit quantity looseQuantity reservedUnits fractionUnit unitsPerPack price reorderPoint idealStock category photo barcode')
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

    // Histórico de fornecedores por produto: quem já vendeu, quantas vezes, último preço e data.
    // As notas vêm ordenadas da mais recente para a mais antiga, então o primeiro registro de
    // cada fornecedor já é a compra mais recente dele.
    const fornecedoresPorProduto = new Map();
    const ultimaCompra = new Map();
    for (const e of entradas) for (const i of e.items || []) {
        const id = String(i.productId);
        if (!ultimaCompra.has(id)) ultimaCompra.set(id, { data: e.issueDate, fornecedor: e.supplierId?.tradeName || e.supplierId?.name || '', preco: i.price });
        if (!e.supplierId?._id) continue;
        const fid = String(e.supplierId._id);
        if (!fornecedoresPorProduto.has(id)) fornecedoresPorProduto.set(id, new Map());
        const doProduto = fornecedoresPorProduto.get(id);
        const ja = doProduto.get(fid);
        if (ja) { ja.compras += 1; ja.quantidadeComprada += i.quantity || 0; }
        else {
            doProduto.set(fid, {
                supplierId: fid, nome: e.supplierId.tradeName || e.supplierId.name || 'Sem nome',
                ultimoPreco: i.price || 0, ultimaCompra: e.issueDate, compras: 1, quantidadeComprada: i.quantity || 0,
            });
        }
    }

    const linhas = [];
    let semMovimento = 0;   // produtos sem mínimo e sem consumo: ficam fora da lista "a repor"
    for (const p of produtos) {
        const id = String(p._id);
        const tamanho = perPack(p);
        const fisico = (p.quantity || 0) + (isFractionable(p) ? (p.looseQuantity || 0) / tamanho : 0);
        const disponivel = Math.max(0, fisico - (p.reservedUnits || 0) / tamanho);
        const consumo = Math.max(0, saidaEmEmbalagens.get(id) || 0);
        const consumoDiario = consumo / janelaDias;
        const { minimo, precisa, motivo } = classificarReposicao({ disponivel, consumoDiario, reorderPoint: p.reorderPoint ?? null, limiteGeral, prazoDias });
        if (!precisa && !incluirTodos) { if (motivo === 'sem_movimento') semMovimento += 1; continue; }
        if (motivo === 'sem_movimento') semMovimento += 1;   // a tela pede todos (todos=1) e filtra lá

        // Estoque ideal: o definido no produto ou, sem ele, o consumo dos dias de cobertura
        const idealProprio = p.idealStock != null;
        const ideal = idealProprio ? p.idealStock : Math.max(minimo, consumoDiario * diasCobertura);
        const paraOIdeal = ideal - disponivel;
        const paraVoltarAoMinimo = minimo - disponivel + (minimo > 0 ? 1 : 0);
        const sugerido = Math.max(0, Math.ceil(Math.max(paraOIdeal, paraVoltarAoMinimo)));
        const compra = ultimaCompra.get(id);
        const fornecedores = [...(fornecedoresPorProduto.get(id)?.values() || [])]
            .sort((a, b) => new Date(b.ultimaCompra) - new Date(a.ultimaCompra));
        // Preço de referência: o do último fornecedor que vendeu o item
        const preco = compra?.preco ?? p.price ?? 0;
        linhas.push({
            productId: id, name: p.name, description: p.description, aliases: p.aliases || [], unit: p.unit,
            category: p.category?.name || 'Sem categoria', thumbUrl: p.photo?.thumbUrl || '',
            barcode: p.barcode || '',
            precisaRepor: precisa,
            disponivel: round(disponivel), reservado: round((p.reservedUnits || 0) / tamanho),
            estoqueMinimo: minimo, minimoProprio: p.reorderPoint != null, motivo,
            estoqueIdeal: round(ideal), idealProprio,
            pontoReposicao: minimo, pontoProprio: p.reorderPoint != null,   // nomes antigos, por compatibilidade
            consumoNoPeriodo: round(consumo), consumoDiario: round(consumoDiario, 3),
            diasRestantes: consumoDiario > 0 ? Math.floor(disponivel / consumoDiario) : null,
            sugerido, precoReferencia: round(preco), valorEstimado: round(sugerido * preco),
            ultimoFornecedor: compra?.fornecedor || '', ultimaCompra: compra?.data || null,
            fornecedores,   // todos os que já venderam este item
            urgente: disponivel <= 0 || (consumoDiario > 0 && disponivel / consumoDiario < 7),
        });
    }
    linhas.sort((a, b) => Number(b.urgente) - Number(a.urgente) || (a.diasRestantes ?? 9999) - (b.diasRestantes ?? 9999) || a.name.localeCompare(b.name, 'pt-BR'));
    // Agrupamento por fornecedor: cada um com os itens que ele já forneceu.
    // Um item pode aparecer em mais de um fornecedor (a tela deixa escolher onde comprar).
    const porFornecedor = new Map();
    const semFornecedor = [];
    for (const l of linhas) {
        if (!l.fornecedores.length) { semFornecedor.push(l.productId); continue; }
        for (const f of l.fornecedores) {
            if (!porFornecedor.has(f.supplierId)) {
                porFornecedor.set(f.supplierId, { supplierId: f.supplierId, nome: f.nome, itens: [], valorEstimado: 0, ultimaCompra: f.ultimaCompra });
            }
            const g = porFornecedor.get(f.supplierId);
            g.itens.push({
                productId: l.productId, nome: l.name, unidade: l.unit, disponivel: l.disponivel, precisaRepor: l.precisaRepor,
                sugerido: l.sugerido, preco: round(f.ultimoPreco), valor: round(l.sugerido * f.ultimoPreco),
                ultimaCompra: f.ultimaCompra, compras: f.compras, quantidadeComprada: f.quantidadeComprada,
            });
            g.valorEstimado = round(g.valorEstimado + l.sugerido * f.ultimoPreco);
            if (new Date(f.ultimaCompra) > new Date(g.ultimaCompra)) g.ultimaCompra = f.ultimaCompra;
        }
    }

    return {
        parametros: { diasCobertura, janelaDias, limiteGeral, prazoDias },
        semMovimento,
        totalItens: linhas.length,
        totalPrecisando: linhas.filter((l) => l.precisaRepor).length,
        valorTotal: round(linhas.reduce((s, l) => s + l.valorEstimado, 0)),
        linhas,
        fornecedores: [...porFornecedor.values()].sort((a, b) => b.itens.length - a.itens.length || a.nome.localeCompare(b.nome, 'pt-BR')),
        semFornecedor,   // itens que nunca foram comprados: precisam de cotação nova
    };
};

module.exports = { sugerirCompras, classificarReposicao };
