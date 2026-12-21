/** Conferência de lista × estoque: filtros e texto das linhas (regras puras, testáveis). */
import type { ConferenceItem } from './api';

const semAcento = (t: string) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export const rotuloDecisao = (d: string) => ({ Pendente: 'Pendente', Vinculado: 'Vinculado ao estoque', Novo: 'Item novo', Ignorado: 'Ignorado' } as Record<string, string>)[d] || d;

/** "12 rolos" · "3 pct (pct c/ 50 un)" · "23 pares" */
export const quantidadeEscrita = (i: Pick<ConferenceItem, 'quantity' | 'unit' | 'pack'>) =>
    `${i.quantity ?? '?'} ${i.unit}${i.pack ? ` (${i.pack})` : ''}`.trim();

export interface FiltroConferencia { busca: string; decisao: string; soDuvidas: boolean; }
export const filtrarConferencia = (itens: ConferenceItem[], f: FiltroConferencia): ConferenceItem[] => {
    const termos = semAcento(f.busca).split(/\s+/).filter(Boolean);
    return itens.filter((i) => {
        if (f.decisao && i.decision !== f.decisao) return false;
        if (f.soDuvidas && !i.check) return false;
        if (!termos.length) return true;
        const alvo = semAcento([i.name, i.brand, i.spec, i.mark, i.note, i.check, i.produto?.name].filter(Boolean).join(' '));
        return termos.every((t) => alvo.includes(t));
    });
};

/** Como a linha aparece como linha de planilha para exportar. */
export const linhaParaPlanilha = (i: ConferenceItem): (string | number | null)[] => [
    i.ref, i.page ?? null, i.name, i.brand, i.spec, i.quantity, i.unit, i.pack, rotuloDecisao(i.decision), i.produto?.name || '', i.produto ? i.produto.quantity : null, i.confirmedQuantity, i.userNote, i.check,
];
export const CABECALHO_PLANILHA = ['Nº', 'Pág.', 'Item (como escrito)', 'Marca', 'Especificação', 'Qtd. escrita', 'Unid.', 'Embalagem', 'Situação', 'Produto no sistema', 'Saldo no sistema', 'Qtd. confirmada', 'Observação', 'Atenção na leitura'];
