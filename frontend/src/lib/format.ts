export const brl = (v: number | undefined | null, max = 2) =>
    (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: max });
export const num = (v: number | undefined | null, digits = 0) =>
    (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const dateBR = (d: string | Date | undefined | null, opts: Intl.DateTimeFormatOptions = {}) =>
    d ? new Date(d).toLocaleDateString('pt-BR', opts) : '-';
export const dateTimeBR = (d: string | Date | undefined | null) =>
    d ? new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
export const shortId = (id?: string) => (id ? id.slice(-6).toUpperCase() : '------');
export const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
export const normalize = (s: string) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Pega o id de um campo que pode vir populado (objeto) ou como string. */
export const refId = (v: any): string => (v && typeof v === 'object' ? v.id || v._id || '' : v || '');
export const refName = (v: any, fallback = '-'): string => (v && typeof v === 'object' ? v.name || fallback : fallback);
/** "1 item" / "3 itens" — evita os "item(ns)" e "pedido(s)" na tela. */
export const plural = (n: number, singular: string, pluralForm: string) => `${(Number(n) || 0).toLocaleString('pt-BR')} ${n === 1 ? singular : pluralForm}`;
