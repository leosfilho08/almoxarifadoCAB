/** Regras puras do empréstimo: prazo (fim do dia) e atraso em dias. */
const DIA = 86400000;

/** "2026-12-30" vale até o fim daquele dia (hora de Recife, UTC-3). */
const fimDoDia = (texto) => {
    const t = String(texto || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return null;
    const d = new Date(`${t}T23:59:59-03:00`);
    return Number.isNaN(d.getTime()) || new Date(`${t}T12:00:00Z`).toISOString().slice(0, 10) !== t ? null : d;
};

const diasDeAtraso = (emprestimo, agora = new Date()) => {
    if (!emprestimo?.dueAt || emprestimo.returnedAt) return 0;
    const atraso = agora.getTime() - new Date(emprestimo.dueAt).getTime();
    return atraso > 0 ? Math.floor(atraso / DIA) + 1 : 0;
};

module.exports = { fimDoDia, diasDeAtraso };
