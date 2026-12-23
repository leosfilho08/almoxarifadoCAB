/**
 * Quanto ainda resta de cada lote, supondo que o almoxarifado usa primeiro o que vence primeiro:
 * o estoque que está na prateleira pertence aos lotes que vencem MAIS TARDE. Distribui-se então o
 * saldo atual do lote mais distante para o mais próximo; o que não recebe saldo já foi consumido.
 * Funções puras (sem banco).
 */
const DIA = 86400000;
const DIAS_AVISO = 30;

/** "2026-12-30" → Date ao meio-dia UTC (não muda de dia em nenhum fuso do Brasil). */
const dataDeValidade = (texto) => {
    const t = String(texto || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return null;
    const d = new Date(`${t}T12:00:00Z`);
    return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== t ? null : d;
};

/** Dias até vencer, contando pelo dia de Recife (0 = vence hoje; negativo = vencido). */
const diasPara = (data, agora = new Date()) => {
    const hoje = new Date(agora.getTime() - 3 * 3600000).toISOString().slice(0, 10);
    return Math.round((Date.parse(new Date(data).toISOString().slice(0, 10)) - Date.parse(hoje)) / DIA);
};

const situacao = (dias) => (dias < 0 ? 'vencido' : dias <= DIAS_AVISO ? 'vencendo' : 'ok');

/**
 * lotes: documentos abertos; estoquePorProduto: Map(productId → saldo na unidade de estoque).
 * Devolve os lotes com { remaining, days, state }, do que vence primeiro para o último.
 */
const distribuir = (lotes, estoquePorProduto, agora = new Date()) => {
    const porProduto = new Map();
    for (const l of lotes) {
        const id = String(l.productId?._id || l.productId);
        if (!porProduto.has(id)) porProduto.set(id, []);
        porProduto.get(id).push(l);
    }
    const saida = [];
    for (const [id, lista] of porProduto) {
        let saldo = Math.max(0, estoquePorProduto.get(id) || 0);
        lista.sort((a, b) => new Date(b.expiryDate) - new Date(a.expiryDate) || new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
        for (const l of lista) {
            const remaining = Math.round(Math.min(saldo, l.quantity) * 1000) / 1000;
            saldo = Math.max(0, saldo - remaining);
            const days = diasPara(l.expiryDate, agora);
            saida.push({ ...l, remaining, days, state: situacao(days) });
        }
    }
    return saida.sort((a, b) => new Date(a.expiryDate) - new Date(b.expiryDate));
};

module.exports = { distribuir, diasPara, dataDeValidade, situacao, DIAS_AVISO };
