import type { Order, UnitType } from '../types';
import { describeItem } from './units';
import { returnStatus } from './returns';

/**
 * Pedido autorizado cujo material AINDA NÃO FOI ENTREGUE ao solicitante: o estoque está reservado
 * (ou já foi baixado ao abrir a entrega) mas o recebimento não foi confirmado.
 * Pedidos antigos (baixa na aprovação, sem recibo digital) ficam de fora de propósito:
 * eles não têm como provar entrega e inundariam a lista.
 */
export const pendenteDeEntrega = (o: Order): boolean =>
    o.status === 'Autorizado' as any
    && o.stockMode === 'reserva'
    && !o.receipt?.confirmedAt
    && returnStatus(o) !== 'total';

/** Dias desde a autorização (espera). */
export const diasAguardando = (o: Order, agora = Date.now()) =>
    Math.max(0, Math.floor((agora - new Date(o.authorizedAt || o.createdAt).getTime()) / 86400000));

export interface LinhaSeparacao { chave: string; produto: string; quantidade: string; pedidos: number; setores: string[]; maisAntigoDias: number; }

/**
 * Lista de separação: junta os itens de todos os pedidos pendentes de entrega por produto,
 * somando por unidade (ex.: "5 Pacote" e "20 Folha" do mesmo papel viram duas linhas no texto).
 */
export const consolidarPendentes = (pedidos: Order[], agora = Date.now()): LinhaSeparacao[] => {
    const mapa = new Map<string, { produto: any; nome: string; totais: Map<UnitType, number>; pedidos: Set<string>; setores: Set<string>; dias: number }>();
    for (const o of pedidos) {
        const dias = diasAguardando(o, agora);
        for (const i of o.items || []) {
            const p: any = i.productId;
            const id = String(p?.id || p?._id || p || '');
            if (!id) continue;
            const m = mapa.get(id) || { produto: p, nome: p?.name || 'Produto removido', totais: new Map(), pedidos: new Set(), setores: new Set(), dias: 0 };
            const u = (i.unitType || 'pack') as UnitType;
            m.totais.set(u, (m.totais.get(u) || 0) + (i.quantity || 0));
            m.pedidos.add(String(o.id));
            if (o.sectorId?.name) m.setores.add(o.sectorId.name);
            m.dias = Math.max(m.dias, dias);
            mapa.set(id, m);
        }
    }
    return [...mapa.entries()].map(([chave, m]) => ({
        chave, produto: m.nome,
        quantidade: [...m.totais.entries()].map(([u, q]) => describeItem(m.produto, q, u)).join(' + '),
        pedidos: m.pedidos.size, setores: [...m.setores].sort((a, b) => a.localeCompare(b, 'pt-BR')), maisAntigoDias: m.dias,
    })).sort((a, b) => a.produto.localeCompare(b.produto, 'pt-BR', { numeric: true }));
};
