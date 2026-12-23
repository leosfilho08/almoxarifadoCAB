/** Avisos do sino para empréstimos, garantias e validades (funções puras). */
const { diasPara, DIAS_AVISO } = require('./validade');
const { diasDeAtraso } = require('./emprestimos');

const quandoTexto = (dias) => (dias < 0 ? `venceu há ${-dias} dia(s)` : dias === 0 ? 'vence hoje' : `vence em ${dias} dia(s)`);

const avisosEmprestimo = (atrasados, agora = new Date()) => atrasados.map((e) => {
    const dias = diasDeAtraso(e, agora);
    return {
        id: `emprestimo:${e._id}:${dias}`, tipo: dias >= 7 ? 'erro' : 'aviso', titulo: 'Empréstimo atrasado',
        mensagem: `${e.tagNumber} ${e.name} com ${e.borrowerName} está ${dias} dia(s) atrasado (${e.number}).`,
        quando: e.dueAt, link: 'patrimony-loans',
    };
});

/** Um aviso só, resumindo (várias garantias vencem juntas quando a compra foi junta). */
const avisosGarantia = (bens, agora = new Date()) => {
    const perto = bens.map((b) => ({ b, dias: diasPara(b.warrantyUntil, agora) })).filter((x) => x.dias >= 0 && x.dias <= DIAS_AVISO);
    if (!perto.length) return [];
    const { b, dias } = perto[0];
    return [{
        id: `garantia:${b._id}:${perto.length}`, tipo: 'aviso', titulo: perto.length === 1 ? 'Garantia terminando' : `${perto.length} garantias terminando`,
        mensagem: `${b.tagNumber} ${b.name}: a garantia ${quandoTexto(dias)}${perto.length > 1 ? ` (e mais ${perto.length - 1})` : ''}. Se há defeito, acione agora.`,
        quando: agora, link: 'patrimony',
    }];
};

const avisosValidade = (lotes, agora = new Date()) => {
    const comSaldo = lotes.filter((l) => l.remaining > 0 && l.state !== 'ok');
    const grupo = (estado, tipo, titulo) => {
        const g = comSaldo.filter((l) => l.state === estado);
        if (!g.length) return [];
        const p = g[0];
        return [{
            id: `validade:${estado}:${p._id}:${g.length}`, tipo, titulo,
            mensagem: `${p.productName}: ${p.remaining} ${p.unit} ${quandoTexto(diasPara(p.expiryDate, agora))}${g.length > 1 ? ` (e mais ${g.length - 1} lote(s))` : ''}.`,
            quando: agora, link: 'validity',
        }];
    };
    return [...grupo('vencido', 'erro', 'Material vencido no estoque'), ...grupo('vencendo', 'aviso', 'Use primeiro: material vencendo')];
};

module.exports = { avisosEmprestimo, avisosGarantia, avisosValidade };
