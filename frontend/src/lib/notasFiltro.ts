/** Filtros, ordenação e agrupamento da lista de notas da Receita (funções puras, testadas). */
import { normalize, parseValorBR, dentroDaFaixa } from './format';

export interface NotaLista {
    id: string; chave: string; status: 'Nova' | 'Lançada' | 'Ignorada' | 'Cancelada';
    emitenteCnpj: string; emitenteNome: string; numero: string; emitidaEm?: string; valor: number; temXml: boolean;
}
export type AbaNotas = 'Nova' | 'Lançada' | 'Ignorada' | 'Cancelada' | 'Colegio' | 'todas';
export type OrdemNotas = 'recentes' | 'antigas' | 'maior' | 'menor' | 'empresa';
export interface FiltroNotas { aba: AbaNotas; empresa: string; cnpj: string; numero: string; de: string; ate: string; valorMin?: string; valorMax?: string; chave?: string }

export const filtroVazio = (aba: AbaNotas = 'Nova'): FiltroNotas => ({ aba, empresa: '', cnpj: '', numero: '', de: '', ate: '', valorMin: '', valorMax: '' });
export const temFiltro = (f: FiltroNotas) => !!(f.empresa || f.cnpj || f.numero || f.de || f.ate || f.valorMin || f.valorMax);

const digitos = (s: string) => (s || '').replace(/\D/g, '');
const semZeros = (s: string) => digitos(s).replace(/^0+/, '');

/** Dia local (AAAA-MM-DD) de uma data ISO; vazio quando a nota não tem data. */
export const diaLocal = (iso?: string): string => {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/** Nota emitida pelo próprio colégio (não é compra: não entra no estoque). */
export const ehDoColegio = (n: NotaLista, escolaCnpj?: string) => !!escolaCnpj && digitos(n.emitenteCnpj) === digitos(escolaCnpj);

/**
 * Procura uma chave de acesso (44 números) num texto colado: DANFE, link do QR Code, chave com espaços ou pontos.
 * Só aceita quando há exatamente uma chave possível, para nunca juntar números de campos diferentes.
 */
export const acharChaveNota = (texto: string): string | null => {
    const t = String(texto || '');
    const p = t.match(/[?&]p=(\d{44})/); if (p) return p[1];
    const direto = t.match(/(?<!\d)\d{44}(?!\d)/); if (direto) return direto[0];
    const grupos = t.match(/(?<!\d)(?:\d{4}[ .\-]){10}\d{4}(?!\d)/); if (grupos) return grupos[0].replace(/\D/g, '');
    return null;
};

export const filtrarNotas = <T extends NotaLista>(notas: T[], f: FiltroNotas, escolaCnpj?: string): T[] => {
    if (f.chave) return notas.filter((n) => n.chave === f.chave);
    const emp = normalize(f.empresa).trim(); const cnpj = digitos(f.cnpj); const num = semZeros(f.numero);
    const vMin = parseValorBR(f.valorMin || ''); const vMax = parseValorBR(f.valorMax || '');
    return notas.filter((n) => {
        const doColegio = ehDoColegio(n, escolaCnpj);
        if (f.aba === 'Colegio') { if (!doColegio) return false; }
        else if (f.aba !== 'todas') { if (doColegio || n.status !== f.aba) return false; }
        if (emp && !normalize(n.emitenteNome).includes(emp)) return false;
        if (cnpj && !digitos(n.emitenteCnpj).includes(cnpj)) return false;
        if (num && !semZeros(n.numero).includes(num)) return false;
        if ((vMin != null || vMax != null) && !dentroDaFaixa(n.valor, vMin, vMax)) return false;
        if (f.de || f.ate) {
            const dia = diaLocal(n.emitidaEm);
            if (!dia || (f.de && dia < f.de) || (f.ate && dia > f.ate)) return false;
        }
        return true;
    });
};

export const ordenarNotas = <T extends NotaLista>(notas: T[], ordem: OrdemNotas): T[] => {
    const t = (n: T) => (n.emitidaEm ? new Date(n.emitidaEm).getTime() : 0);
    const c = [...notas];
    switch (ordem) {
        case 'antigas': return c.sort((a, b) => t(a) - t(b));
        case 'maior': return c.sort((a, b) => b.valor - a.valor);
        case 'menor': return c.sort((a, b) => a.valor - b.valor);
        case 'empresa': return c.sort((a, b) => a.emitenteNome.localeCompare(b.emitenteNome, 'pt-BR') || t(b) - t(a));
        default: return c.sort((a, b) => t(b) - t(a));
    }
};

export const mesDe = (n: NotaLista) => diaLocal(n.emitidaEm).slice(0, 7) || 'sem-data';
export const rotuloMes = (chave: string) => {
    if (chave === 'sem-data') return 'Sem data';
    const [a, m] = chave.split('-').map(Number);
    return new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
};

/** Quantidade e valor por mês (para o cabeçalho de cada grupo) e total geral. */
export const resumirNotas = (notas: NotaLista[]) => {
    const porMes = new Map<string, { qtd: number; valor: number }>();
    for (const n of notas) { const k = mesDe(n); const r = porMes.get(k) || { qtd: 0, valor: 0 }; r.qtd++; r.valor += n.valor; porMes.set(k, r); }
    return { porMes, qtd: notas.length, valor: notas.reduce((s, n) => s + n.valor, 0) };
};

/** Atalhos de período: devolve [de, ate] em AAAA-MM-DD. */
export const periodoAtalho = (tipo: '7d' | '30d' | 'mes' | 'ano', hoje = new Date()): [string, string] => {
    const p = (n: number) => String(n).padStart(2, '0');
    const f = (d: Date) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    const fim = f(hoje);
    if (tipo === 'mes') return [f(new Date(hoje.getFullYear(), hoje.getMonth(), 1)), fim];
    if (tipo === 'ano') return [f(new Date(hoje.getFullYear(), 0, 1)), fim];
    const ini = new Date(hoje); ini.setDate(ini.getDate() - (tipo === '7d' ? 6 : 29));
    return [f(ini), fim];
};
