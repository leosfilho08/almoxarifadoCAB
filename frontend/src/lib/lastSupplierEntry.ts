import type { Product, ProductEntry } from '../types';

/**
 * "Repetir última nota do fornecedor": acha a nota mais recente do fornecedor e monta os
 * itens com o cadastro ATUAL dos produtos (ignora produtos excluídos ou desativados).
 * Quantidade, unidade e preço vêm da nota anterior — quem lança só ajusta o que mudou.
 */
export const ultimaNotaDoFornecedor = (entries: ProductEntry[], supplierId: string, ignorarId?: string) =>
    entries
        .filter((e) => (e.supplierId as any)?.id === supplierId || (e.supplierId as any) === supplierId)
        .filter((e) => !ignorarId || e.id !== ignorarId)
        .sort((a, b) => new Date(b.issueDate).getTime() - new Date(a.issueDate).getTime())[0];

export const itensParaRepetir = (nota: ProductEntry | undefined, produtos: Product[]) => {
    if (!nota) return { itens: [], ignorados: 0 };
    const porId = new Map(produtos.map((p) => [p.id, p]));
    const itens: { productId: Product; quantity: number; price: number; unitType: 'pack' | 'fraction' }[] = [];
    let ignorados = 0;
    for (const i of nota.items || []) {
        const p = porId.get((i.productId as any)?.id || (i.productId as any));
        if (!p || p.isActive === false) { ignorados++; continue; }
        itens.push({ productId: p, quantity: i.quantity, price: i.price, unitType: (i as any).unitType === 'fraction' ? 'fraction' : 'pack' });
    }
    return { itens, ignorados };
};

/**
 * O que este fornecedor já vendeu: por produto, o preço da compra mais recente, a quantidade e a data.
 * Serve para preencher o preço sozinho e para marcar de uma vez os produtos que ele costuma fornecer.
 */
export const produtosDoFornecedor = (entries: ProductEntry[], supplierId: string, ignorarId?: string) => {
    const mapa = new Map<string, { price: number; quantity: number; unitType: 'pack' | 'fraction'; date: string; vezes: number }>();
    const notas = entries
        .filter((e) => ((e.supplierId as any)?.id || (e.supplierId as any)) === supplierId && (!ignorarId || e.id !== ignorarId))
        .sort((a, b) => new Date(b.issueDate).getTime() - new Date(a.issueDate).getTime());   // mais recente primeiro
    for (const n of notas) for (const i of n.items || []) {
        const id = (i.productId as any)?.id || (i.productId as any);
        if (!id) continue;
        const atual = mapa.get(id);
        if (atual) atual.vezes += 1;
        else mapa.set(id, { price: i.price, quantity: i.quantity, unitType: (i as any).unitType === 'fraction' ? 'fraction' : 'pack', date: n.issueDate as any, vezes: 1 });
    }
    return mapa;
};
