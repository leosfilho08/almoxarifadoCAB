import type { Product, ConsumoDireto } from '../types';

/** O que o formulário de nota guarda no rascunho (os itens só com o id do produto). */
export interface EstadoNota {
    invoiceNumber: string; supplierId: string; issueDate: string; notes: string; discount: number;
    documentTotal: number | ''; accessKey: string; documentType: string;
    items: { productId: { id: string } | any; quantity: number; price: number; unitType?: string; storageLocationId?: string; destino?: 'estoque' | 'consumo' }[];
    consumo?: ConsumoDireto;
    compraRapida?: boolean;
}

export const paraRascunho = (e: EstadoNota) => ({
    invoiceNumber: e.invoiceNumber, supplierId: e.supplierId || undefined, issueDate: e.issueDate, notes: e.notes,
    discount: e.discount || 0, documentTotal: e.documentTotal === '' ? undefined : e.documentTotal,
    accessKey: e.accessKey, documentType: e.documentType,
    items: e.items.filter((i) => i.productId?.id).map((i) => ({ productId: i.productId.id, quantity: i.quantity, price: i.price, unitType: i.unitType === 'fraction' ? 'fraction' : 'pack', ...(i.storageLocationId ? { storageLocationId: i.storageLocationId } : {}), ...(i.destino === 'consumo' ? { destino: 'consumo' } : {}) })),
    ...(e.compraRapida ? { compraRapida: true } : {}),
    ...(e.consumo && (e.compraRapida || e.items.some((i) => i.destino === 'consumo')) ? { consumo: e.consumo } : {}),
});

/**
 * Nada que valha guardar? (A data de hoje sozinha não conta: a tela já a preenche.)
 * Mesma regra do servidor, para não criar rascunho vazio nem ficar chamando a API à toa.
 */
export const semConteudo = (e: EstadoNota) =>
    !e.items.length && !e.invoiceNumber.trim() && !e.supplierId && !e.notes.trim() && !e.accessKey && e.documentTotal === '' && !e.discount;

/** Itens do rascunho com o cadastro ATUAL dos produtos; os que sumiram ou foram desativados ficam de fora. */
export const itensDoRascunho = (rascunho: any, produtos: Product[]) => {
    const porId = new Map(produtos.map((p) => [p.id, p]));
    const itens: any[] = []; let perdidos = 0;
    for (const i of rascunho?.items || []) {
        const p = porId.get(i.productId?.id || i.productId);
        if (!p || p.isActive === false) { perdidos++; continue; }
        itens.push({ productId: p, quantity: i.quantity, price: i.price, unitType: i.unitType === 'fraction' ? 'fraction' : 'pack', ...(i.storageLocationId ? { storageLocationId: String(i.storageLocationId?.id || i.storageLocationId) } : {}), ...(i.destino === 'consumo' ? { destino: 'consumo' } : {}) });
    }
    return { itens, perdidos };
};

/** Conferência do total lançado com o total impresso no documento. */
export const conferirTotal = (totalLancado: number, totalDocumento: number | '') => {
    if (totalDocumento === '' || totalDocumento == null) return null;
    const diferenca = Math.round((totalLancado - Number(totalDocumento)) * 100) / 100;
    return { diferenca, confere: Math.abs(diferenca) < 0.01, acimaDoDocumento: diferenca > 0 };
};

/** "há 3 min", "há 2 h", "ontem" — para a lista de rascunhos. */
export const haQuanto = (data: string | Date, agora = Date.now()) => {
    const min = Math.max(0, Math.round((agora - new Date(data).getTime()) / 60000));
    if (min < 1) return 'agora há pouco';
    if (min < 60) return `há ${min} min`;
    const h = Math.round(min / 60);
    if (h < 24) return `há ${h} h`;
    const d = Math.round(h / 24);
    return d === 1 ? 'ontem' : `há ${d} dias`;
};
