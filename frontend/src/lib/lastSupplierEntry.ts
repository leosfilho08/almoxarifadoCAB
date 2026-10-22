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
