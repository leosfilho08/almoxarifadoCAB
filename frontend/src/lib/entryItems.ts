/**
 * Itens da nota no formato que o servidor espera.
 * A UNIDADE (unitType) precisa ir junto: sem ela, 339 gramas seriam gravadas como 339 quilos.
 */
export interface ItemNaTela { productId: { id: string } | null | undefined; quantity: number; price: number; unitType?: 'pack' | 'fraction'; storageLocationId?: string; destino?: 'estoque' | 'consumo' }

export const montarItensParaSalvar = (itens: ItemNaTela[]) =>
    itens
        .filter((i) => i.productId)
        .map((i) => ({
            productId: i.productId!.id,
            quantity: i.quantity,
            price: i.price,
            unitType: i.unitType === 'fraction' ? 'fraction' : 'pack',
            ...(i.storageLocationId && i.destino !== 'consumo' ? { storageLocationId: i.storageLocationId } : {}),
            ...(i.destino === 'consumo' ? { destino: 'consumo' as const } : {}),
            ...((i as any).expiryDate && i.destino !== 'consumo' ? { expiryDate: String((i as any).expiryDate).slice(0, 10) } : {}),
        }));
