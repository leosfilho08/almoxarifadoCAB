/**
 * Patrimônio com análise (somente dentro do sistema, para quem tem login —
 * a ficha pública aberta pela plaqueta continua SEM valores).
 *
 *  - Pendências de cadastro: bens sem responsável, sem local, sem nota fiscal.
 *  - Bens parados: sem movimentação há muito tempo.
 *  - Depreciação linear por classificação: acumulada e valor contábil líquido.
 *  - Totais por classificação e por setor.
 */
const Patrimony = require('../models/Patrimony');
const PatrimonyMovement = require('../models/PatrimonyMovement');
const DepreciationRule = require('../models/DepreciationRule');

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();

/** Taxas usuais (a confirmar com a contabilidade). Chave: trecho da classificação. */
const TAXAS_PADRAO = [
    ['COMPUTADOR', 20], ['INFORMATICA', 20], ['PERIFERICO', 20], ['VEICULO', 20],
    ['MOVE', 10], ['UTENSILIO', 10], ['MAQUINA', 10], ['EQUIPAMENTO', 10], ['INSTALAC', 10], ['SOM', 10], ['ELETRO', 10],
    ['EDIFICAC', 4], ['IMOVE', 4], ['PREDIO', 4],
];

const taxaPadrao = (classificacao) => {
    const c = semAcento(classificacao);
    const achada = TAXAS_PADRAO.find(([trecho]) => c.includes(trecho));
    return achada ? achada[1] : 10;
};

/** Depreciação linear até a data de referência. */
const depreciar = (valor, aquisicao, taxaAnual, residualPct, ref = new Date()) => {
    if (!valor || !aquisicao || !taxaAnual) return { acumulada: 0, liquido: round2(valor), percentual: 0, totalmenteDepreciado: false };
    const meses = Math.max(0, (ref.getFullYear() - aquisicao.getFullYear()) * 12 + (ref.getMonth() - aquisicao.getMonth()));
    const depreciavel = valor * (1 - (residualPct || 0) / 100);
    const acumulada = Math.min(depreciavel, depreciavel * (taxaAnual / 100) * (meses / 12));
    return {
        acumulada: round2(acumulada), liquido: round2(valor - acumulada),
        percentual: depreciavel ? round2((acumulada / depreciavel) * 100) : 0,
        totalmenteDepreciado: acumulada >= depreciavel - 0.005,
    };
};

/** Regras efetivas: as salvas + as padrão para classificações ainda sem regra. */
const regrasEfetivas = async () => {
    const [salvas, classificacoes] = await Promise.all([DepreciationRule.find({}).lean(), Patrimony.distinct('classification')]);
    const mapa = new Map(salvas.map((r) => [r.classification, { classification: r.classification, annualRate: r.annualRate, residualPercent: r.residualPercent || 0, origem: 'definida' }]));
    for (const c of classificacoes.filter(Boolean)) if (!mapa.has(c)) mapa.set(c, { classification: c, annualRate: taxaPadrao(c), residualPercent: 0, origem: 'padrão' });
    return [...mapa.values()].sort((a, b) => a.classification.localeCompare(b.classification, 'pt-BR'));
};

const analisarPatrimonio = async ({ mesesParado = 24, ref = new Date() } = {}) => {
    const [bens, regras, ultimas] = await Promise.all([
        Patrimony.find({ isActive: { $ne: false } }).populate('sector', 'name').populate('location', 'name').populate('responsible', 'name').lean(),
        regrasEfetivas(),
        PatrimonyMovement.aggregate([{ $group: { _id: '$patrimonyId', ultima: { $max: '$createdAt' } } }]).catch(() => []),
    ]);
    const regraDe = new Map(regras.map((r) => [r.classification, r]));
    const ultimaMov = new Map(ultimas.map((u) => [String(u._id), u.ultima]));
    const limiteParado = new Date(ref.getFullYear(), ref.getMonth() - mesesParado, ref.getDate());

    const linhas = bens.map((b) => {
        const regra = regraDe.get(b.classification) || { annualRate: taxaPadrao(b.classification), residualPercent: 0 };
        const valorTotal = (b.value || 0) * (b.quantity || 1);
        const dep = depreciar(valorTotal, b.acquisitionDate ? new Date(b.acquisitionDate) : null, regra.annualRate, regra.residualPercent, ref);
        const ultima = ultimaMov.get(String(b._id)) || b.acquisitionDate;
        return {
            id: String(b._id), tombamento: b.tagNumber, nome: b.name, classificacao: b.classification || 'Sem classificação',
            setor: b.sector?.name || 'Sem setor', local: b.location?.name || '', responsavel: b.responsible?.name || '',
            status: b.status, notaFiscal: b.invoiceNumber || '', aquisicao: b.acquisitionDate, quantidade: b.quantity || 1,
            valorAquisicao: round2(valorTotal), taxaAnual: regra.annualRate, ...dep,
            ultimaMovimentacao: ultima, parado: ultima ? new Date(ultima) < limiteParado : false,
        };
    });

    const agrupar = (chave) => {
        const m = new Map();
        for (const l of linhas) {
            const k = l[chave] || '—';
            const g = m.get(k) || { grupo: k, bens: 0, valorAquisicao: 0, depreciacao: 0, valorLiquido: 0, totalmenteDepreciados: 0 };
            g.bens += l.quantidade; g.valorAquisicao += l.valorAquisicao; g.depreciacao += l.acumulada; g.valorLiquido += l.liquido;
            if (l.totalmenteDepreciado) g.totalmenteDepreciados++;
            m.set(k, g);
        }
        return [...m.values()].map((g) => ({ ...g, valorAquisicao: round2(g.valorAquisicao), depreciacao: round2(g.depreciacao), valorLiquido: round2(g.valorLiquido) }))
            .sort((a, b) => b.valorAquisicao - a.valorAquisicao);
    };

    return {
        referencia: ref, mesesParado,
        resumo: {
            bens: linhas.reduce((s, l) => s + l.quantidade, 0), registros: linhas.length,
            valorAquisicao: round2(linhas.reduce((s, l) => s + l.valorAquisicao, 0)),
            depreciacao: round2(linhas.reduce((s, l) => s + l.acumulada, 0)),
            valorLiquido: round2(linhas.reduce((s, l) => s + l.liquido, 0)),
            semResponsavel: linhas.filter((l) => !l.responsavel).length,
            semLocal: linhas.filter((l) => !l.local).length,
            semNotaFiscal: linhas.filter((l) => !l.notaFiscal).length,
            parados: linhas.filter((l) => l.parado).length,
            totalmenteDepreciados: linhas.filter((l) => l.totalmenteDepreciado).length,
        },
        porClassificacao: agrupar('classificacao'),
        porSetor: agrupar('setor'),
        regras,
        linhas,
    };
};

module.exports = { analisarPatrimonio, regrasEfetivas, depreciar, taxaPadrao };
