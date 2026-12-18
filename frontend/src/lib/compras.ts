/** Solicitações de compra: nomes na tela, filtros e prazo (regras puras, testáveis). */

export type StatusCompra = 'Pendente' | 'Aprovada' | 'Comprada' | 'Chegou' | 'Retirada' | 'Recusada' | 'Cancelada';
export const CATEGORIAS_COMPRA = ['Uso/Consumo', 'Suprimentos', 'Bens'] as const;

type Variante = 'success' | 'warning' | 'danger' | 'info' | 'secondary' | 'primary';
/** "Aprovada" e "Recusada" são os nomes gravados; na tela viram "Autorizada" e "Não autorizada". */
export const STATUS_COMPRA: Record<StatusCompra, { rotulo: string; cor: Variante; ordem: number }> = {
    Pendente: { rotulo: 'Aguardando autorização', cor: 'warning', ordem: 1 },
    Aprovada: { rotulo: 'Autorizada', cor: 'info', ordem: 2 },
    Comprada: { rotulo: 'Comprada', cor: 'primary', ordem: 3 },
    Chegou: { rotulo: 'Chegou', cor: 'success', ordem: 4 },
    Retirada: { rotulo: 'Retirada', cor: 'secondary', ordem: 5 },
    Recusada: { rotulo: 'Não autorizada', cor: 'danger', ordem: 6 },
    Cancelada: { rotulo: 'Cancelada', cor: 'secondary', ordem: 7 },
};
export const rotuloStatus = (s: string) => STATUS_COMPRA[s as StatusCompra]?.rotulo || s;
export const ABERTAS: StatusCompra[] = ['Pendente', 'Aprovada', 'Comprada', 'Chegou'];

const semAcento = (t: string) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const dia0 = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

/** Dias até a previsão de chegada (negativo = passou). null se não há previsão. */
export const diasParaChegar = (expectedArrival?: string | null, agora = new Date()): number | null => {
    if (!expectedArrival) return null;
    const d = new Date(expectedArrival);
    if (Number.isNaN(d.getTime())) return null;
    const hoje = new Date(Date.UTC(agora.getFullYear(), agora.getMonth(), agora.getDate()));   // dia do calendário local
    return Math.round((dia0(d) - dia0(hoje)) / 86400000);
};
export const textoPrazo = (dias: number | null): string => dias == null ? '' : dias === 0 ? 'chega hoje' : dias === 1 ? 'chega amanhã' : dias > 1 ? `chega em ${dias} dias` : dias === -1 ? 'atrasada 1 dia' : `atrasada ${-dias} dias`;

export interface FiltrosCompra { busca: string; status: string; categoria: string; urgencia: string; modalidade: string; soAtrasadas?: boolean; }
export const FILTROS_VAZIOS: FiltrosCompra = { busca: '', status: '', categoria: '', urgencia: '', modalidade: '' };

/** status: '' = todas · 'abertas' = em andamento · 'apos:compra' etc. não existe: use o nome do status. */
export const filtrarSolicitacoes = <T extends Record<string, any>>(lista: T[], f: FiltrosCompra, agora = new Date()): T[] => {
    const termos = semAcento(f.busca).split(/\s+/).filter(Boolean);
    return lista.filter((r) => {
        if (f.status === 'abertas' ? !ABERTAS.includes(r.status) : f.status && r.status !== f.status) return false;
        if (f.categoria && (r.category || 'Uso/Consumo') !== f.categoria) return false;
        if (f.urgencia && r.urgency !== f.urgencia) return false;
        if (f.modalidade && r.purchaseMode !== f.modalidade) return false;
        if (f.soAtrasadas) { const d = r.status === 'Comprada' ? diasParaChegar(r.expectedArrival, agora) : null; if (d == null || d >= 0) return false; }
        if (!termos.length) return true;
        // Código ("SC-2026-0012", "2026-12" ou só "12"), item, descrição, quem pediu, setor, loja e rastreio
        const alvo = semAcento([r.number, r.name, r.description, r.justification, r.requestedBy?.name, r.sectorId?.name, r.store, r.trackingCode, r.productId?.name].filter(Boolean).join(' '));
        const soNumero = (t: string) => /^\d{1,4}$/.test(t) && new RegExp(`-0*${Number(t)}$`).test(semAcento(r.number || ''));
        // Número curto (1 a 4 dígitos) vale só como "número da solicitação": "12" acha SC-2026-0012, não todo código com 12 dentro
        return termos.every((t) => (/^\d{1,4}$/.test(t) ? soNumero(t) : alvo.includes(t)));
    });
};

/** Quantas solicitações há em cada etapa (para os cartões do topo). */
export const contarEtapas = (lista: { status: string }[]) => {
    const n = (s: string) => lista.filter((r) => r.status === s).length;
    return { autorizar: n('Pendente'), comprar: n('Aprovada'), caminho: n('Comprada'), retirar: n('Chegou') };
};
