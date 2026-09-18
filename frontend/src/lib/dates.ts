/** Utilitários de período (semana: segunda a domingo; mês: dia 1 ao último dia). */
export type PeriodType = 'week' | 'month';

const pad = (n: number) => String(n).padStart(2, '0');
export const toInputDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toInputMonth = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export const fromInputDate = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

export const startOfWeek = (ref: Date) => {
    const d = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
    const dow = (d.getDay() + 6) % 7; // segunda = 0
    d.setDate(d.getDate() - dow);
    return d;
};

export const periodRange = (type: PeriodType, ref: Date) => {
    if (type === 'week') {
        const start = startOfWeek(ref);
        const end = new Date(start); end.setDate(start.getDate() + 6); end.setHours(23, 59, 59, 999);
        return { start, end };
    }
    const start = new Date(ref.getFullYear(), ref.getMonth(), 1);
    const end = new Date(ref.getFullYear(), ref.getMonth() + 1, 0, 23, 59, 59, 999);
    return { start, end };
};

export const shiftPeriod = (type: PeriodType, ref: Date, delta: number) => {
    const d = new Date(ref);
    if (type === 'week') d.setDate(d.getDate() + 7 * delta);
    else d.setMonth(d.getMonth() + delta, 1);
    return d;
};

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const periodLabel = (type: PeriodType, ref: Date) => {
    const { start, end } = periodRange(type, ref);
    if (type === 'month') return `${MONTHS[start.getMonth()][0].toUpperCase()}${MONTHS[start.getMonth()].slice(1)} de ${start.getFullYear()}`;
    const f = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
    return `Semana de ${f(start)} a ${f(end)}/${end.getFullYear()}`;
};
