export const brl = (v: number | undefined | null, max = 2) =>
    (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: max });
export const num = (v: number | undefined | null, digits = 0) =>
    (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const dateBR = (d: string | Date | undefined | null, opts: Intl.DateTimeFormatOptions = {}) =>
    d ? new Date(d).toLocaleDateString('pt-BR', opts) : '-';
export const dateTimeBR = (d: string | Date | undefined | null) =>
    d ? new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
export const shortId = (id?: string) => (id ? id.slice(-6).toUpperCase() : '------');
/** Lê um valor digitado em reais: "1.234,56", "1234,56", "R$ 80", "80.5". Vazio ou inválido → null. */
export const parseValorBR = (texto: string): number | null => {
    let t = (texto || '').replace(/R\$|\s/g, '');
    if (!t) return null;
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');      // 1.234 = mil duzentos e trinta e quatro
    const n = Number(t);
    return Number.isFinite(n) && n >= 0 ? n : null;
};
/** Confere se o valor cabe na faixa (limites vazios não restringem; tolera centavos de arredondamento). */
export const dentroDaFaixa = (valor: number, min: number | null, max: number | null) =>
    (min == null || valor >= min - 0.005) && (max == null || valor <= max + 0.005);
export const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
export const normalize = (s: string) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Pega o id de um campo que pode vir populado (objeto) ou como string. */
export const refId = (v: any): string => (v && typeof v === 'object' ? v.id || v._id || '' : v || '');
export const refName = (v: any, fallback = '-'): string => (v && typeof v === 'object' ? v.name || fallback : fallback);

/** Hoje no relógio de quem está usando, no formato dos campos de data (AAAA-MM-DD). */
export const todayISO = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** "1 item" / "3 itens" — evita os "item(ns)" e "pedido(s)" na tela. */
export const plural = (n: number, singular: string, pluralForm: string) => `${(Number(n) || 0).toLocaleString('pt-BR')} ${n === 1 ? singular : pluralForm}`;
