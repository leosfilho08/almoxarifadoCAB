/**
 * Painel de indicadores para a direção.
 * Usa o MESMO motor dos relatórios (reportEngine), então os valores batem com eles.
 *
 *  - Evolução mensal: gasto (saídas − devoluções, pelo custo médio), reposições e pedidos,
 *    com comparação ao mês anterior e ao mesmo mês do ano passado.
 *  - Gasto por setor mês a mês e orçamento mensal por setor.
 *  - Indicadores do processo: tempo de aprovação e de retirada, negados, reservas paradas.
 *  - Inventário: acurácia por contagem e perdas por categoria.
 */
const Order = require('../models/Order');
const Sector = require('../models/Sector');
const StockCount = require('../models/StockCount');
const { carregarMovimentos, custoMedio } = require('./reportEngine');
const { perPack } = require('./stock');

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const chaveMes = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const rotuloMes = (chave) => { const [a, m] = chave.split('-'); return `${m}/${a}`; };
const variacao = (atual, anterior) => (anterior ? round2(((atual - anterior) / anterior) * 100) : null);
const mediana = (arr) => { if (!arr.length) return null; const s = [...arr].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

const indicadores = async ({ meses = 12, referencia = new Date() } = {}) => {
    // Janela: N meses até o mês de referência, mais 12 meses antes para a comparação anual
    const fimRef = new Date(referencia.getFullYear(), referencia.getMonth() + 1, 0, 23, 59, 59, 999);
    const chaves = [];
    for (let k = meses - 1; k >= 0; k--) chaves.push(chaveMes(new Date(referencia.getFullYear(), referencia.getMonth() - k, 1)));
    const chavesAnoAnterior = chaves.map((c) => { const [a, m] = c.split('-'); return `${Number(a) - 1}-${m}`; });

    const { produtos, mov, nomeSetor } = await carregarMovimentos();
    const porId = new Map(produtos.map((p) => [String(p._id), p]));

    // ── Valores por mês e por setor (custo médio até o fim de cada mês) ─────────
    const gastoMes = new Map(); const reposicaoMes = new Map(); const pedidosMes = new Map();
    const setorMes = new Map();   // setorId → Map(chave → R$)
    const perdasCategoria = new Map();
    for (const [id, lista] of mov) {
        const p = porId.get(id);
        for (const m of lista) {
            if (m.date > fimRef) continue;
            const ch = chaveMes(m.date);
            const fimDoMes = new Date(m.date.getFullYear(), m.date.getMonth() + 1, 0, 23, 59, 59);
            if (m.tipo === 'ENTRADA') { reposicaoMes.set(ch, (reposicaoMes.get(ch) || 0) + m.qty * m.price); continue; }
            const custo = custoMedio(lista, fimDoMes, p?.price);
            if (m.tipo === 'SAÍDA' || m.tipo === 'DEVOLUÇÃO' || m.tipo === 'CONSUMO DIRETO') {   // consumo direto também é gasto do setor (e conta no orçamento)
                const valor = -m.qty * custo;                        // saída positiva, devolução negativa
                gastoMes.set(ch, (gastoMes.get(ch) || 0) + valor);
                if (!setorMes.has(m.sectorId)) setorMes.set(m.sectorId, new Map());
                const sm = setorMes.get(m.sectorId); sm.set(ch, (sm.get(ch) || 0) + valor);
                if (m.tipo === 'SAÍDA' && m.orderId) { if (!pedidosMes.has(ch)) pedidosMes.set(ch, new Set()); pedidosMes.get(ch).add(m.orderId); }
            }
            if (m.tipo === 'AJUSTE INVENT.' && m.qty < 0 && chaves.includes(ch)) {
                const cat = p?.category?.name || 'Sem categoria';
                const atual = perdasCategoria.get(cat) || { categoria: cat, quantidade: 0, valor: 0, itens: new Set() };
                atual.quantidade += -m.qty; atual.valor += -m.qty * custo; atual.itens.add(id);
                perdasCategoria.set(cat, atual);
            }
        }
    }

    const evolucao = chaves.map((ch, i) => {
        const gasto = round2(gastoMes.get(ch) || 0);
        const anterior = i > 0 ? round2(gastoMes.get(chaves[i - 1]) || 0) : round2(gastoMes.get(chaveMes(new Date(Number(ch.slice(0, 4)), Number(ch.slice(5)) - 2, 1))) || 0);
        const anoPassado = round2(gastoMes.get(chavesAnoAnterior[i]) || 0);
        return {
            mes: ch, rotulo: rotuloMes(ch), gasto, reposicao: round2(reposicaoMes.get(ch) || 0), pedidos: pedidosMes.get(ch)?.size || 0,
            gastoAnoPassado: anoPassado, variacaoMesAnterior: variacao(gasto, anterior), variacaoAnoPassado: variacao(gasto, anoPassado),
        };
    });

    // ── Gasto por setor × mês e orçamento ───────────────────────────────────────
    const setores = await Sector.find({}).select('name monthlyBudget isActive').lean();
    const mesAtual = chaves[chaves.length - 1];
    const porSetor = setores.map((s) => {
        const sm = setorMes.get(String(s._id)) || new Map();
        const valores = chaves.map((ch) => round2(sm.get(ch) || 0));
        const noMes = valores[valores.length - 1];
        const orcamento = s.monthlyBudget ?? null;
        const uso = orcamento ? round2((noMes / orcamento) * 100) : null;
        return {
            setorId: String(s._id), setor: s.name, ativo: s.isActive !== false, valores, total: round2(valores.reduce((a, b) => a + b, 0)),
            mediaMensal: round2(valores.reduce((a, b) => a + b, 0) / chaves.length), orcamento, gastoMesAtual: noMes,
            usoOrcamento: uso, alerta: uso == null ? null : uso >= 100 ? 'estourado' : uso >= 80 ? 'atencao' : 'ok',
        };
    }).filter((s) => s.total !== 0 || s.orcamento != null).sort((a, b) => b.total - a.total);

    // ── Processo: tempos, negados e reservas paradas (pedidos dos meses da janela) ──
    const inicioJanela = new Date(Number(chaves[0].slice(0, 4)), Number(chaves[0].slice(5)) - 1, 1);
    const pedidos = await Order.find({ createdAt: { $gte: inicioJanela, $lte: fimRef } })
        .select('status createdAt authorizedAt stockReleasedAt stockMode origin').lean();
    const horas = (a, b) => (new Date(b) - new Date(a)) / 3600000;
    const tAprov = pedidos.filter((o) => o.authorizedAt).map((o) => horas(o.createdAt, o.authorizedAt)).filter((h) => h >= 0);
    const tRetirada = pedidos.filter((o) => o.authorizedAt && o.stockReleasedAt && o.stockMode === 'reserva').map((o) => horas(o.authorizedAt, o.stockReleasedAt)).filter((h) => h >= 0);
    const decididos = pedidos.filter((o) => o.status === 'Autorizado' || o.status === 'Negado');
    const paradas = await Order.countDocuments({ status: 'Autorizado', stockMode: 'reserva', stockReleasedAt: { $exists: false }, authorizedAt: { $lte: new Date(Date.now() - 7 * 86400000) } });
    const processo = {
        pedidos: pedidos.length,
        pendentes: pedidos.filter((o) => o.status === 'Pendente').length,
        viaQr: pedidos.filter((o) => o.origin === 'qr').length,
        horasAprovacaoMediana: tAprov.length ? round2(mediana(tAprov)) : null,
        horasRetiradaMediana: tRetirada.length ? round2(mediana(tRetirada)) : null,
        percentualNegados: decididos.length ? round2((decididos.filter((o) => o.status === 'Negado').length / decididos.length) * 100) : null,
        reservasParadas7Dias: paradas,
    };

    // ── Inventário: acurácia por contagem conciliada ───────────────────────────
    const contagens = await StockCount.find({ status: 'Conciliado' }).sort({ closedAt: -1 }).limit(12).select('name closedAt items').lean();
    const acuracia = contagens.map((c) => {
        const contados = (c.items || []).filter((i) => i.countedQuantity !== null && i.countedQuantity !== undefined);
        const certos = contados.filter((i) => {
            const p = porId.get(String(i.productId)); const t = perPack(p || {});
            return (i.expectedQuantity || 0) * t + (i.expectedLoose || 0) === (i.countedQuantity || 0) * t + (i.countedLoose || 0);
        });
        return { contagem: c.name, data: c.closedAt, itens: contados.length, conferem: certos.length, acuracia: contados.length ? round2((certos.length / contados.length) * 100) : null };
    }).reverse();

    const perdas = [...perdasCategoria.values()].map((x) => ({ categoria: x.categoria, quantidade: round2(x.quantidade), valor: round2(x.valor), produtos: x.itens.size }))
        .sort((a, b) => b.valor - a.valor);

    const atual = evolucao[evolucao.length - 1];
    return {
        referencia: rotuloMes(mesAtual), meses: chaves.map(rotuloMes),
        resumo: {
            gastoMes: atual.gasto, variacaoMesAnterior: atual.variacaoMesAnterior, variacaoAnoPassado: atual.variacaoAnoPassado,
            pedidosMes: atual.pedidos, gastoPeriodo: round2(evolucao.reduce((s, e) => s + e.gasto, 0)),
            reposicaoPeriodo: round2(evolucao.reduce((s, e) => s + e.reposicao, 0)),
            setoresComOrcamento: porSetor.filter((s) => s.orcamento != null).length,
            setoresAcimaDe80: porSetor.filter((s) => s.alerta === 'atencao' || s.alerta === 'estourado').length,
            perdasPeriodo: round2(perdas.reduce((s, x) => s + x.valor, 0)),
            ultimaAcuracia: acuracia.length ? acuracia[acuracia.length - 1].acuracia : null,
        },
        evolucao, porSetor, processo, acuracia, perdas,
    };
};

module.exports = { indicadores, nomeDoMes: rotuloMes };
