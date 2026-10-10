import type { Product, UnitType } from '../types';
import { available } from './units';

export interface ItemRepetido { productId: Product; quantity: number; unitType: UnitType }
export interface AvisoRepeticao { nome: string; pedido: number; incluido: number; unidade: string; motivo: 'ajustado' | 'sem_estoque' | 'inativo' }

/**
 * "Repetir pedido": monta um carrinho novo com os itens de um pedido anterior,
 * usando o cadastro ATUAL dos produtos e respeitando o que está disponível agora
 * (físico − reservado). Devolve também o que precisou ser ajustado ou ficou de fora.
 */
export const repetirPedido = (
    itensAnteriores: { productId: Product | { id: string } | null; quantity: number; unitType?: UnitType }[],
    produtosAtuais: Product[],
): { itens: ItemRepetido[]; avisos: AvisoRepeticao[] } => {
    const porId = new Map(produtosAtuais.map((p) => [p.id, p]));
    const itens: ItemRepetido[] = [];
    const avisos: AvisoRepeticao[] = [];
    for (const anterior of itensAnteriores) {
        const id = (anterior.productId as any)?.id;
        const atual = id ? porId.get(id) : undefined;
        const nome = (anterior.productId as any)?.name || atual?.name || 'Produto removido';
        const unitType: UnitType = anterior.unitType === 'fraction' ? 'fraction' : 'pack';
        if (!atual || atual.isActive === false) {
            avisos.push({ nome, pedido: anterior.quantity, incluido: 0, unidade: '', motivo: 'inativo' });
            continue;
        }
        const unidade = unitType === 'fraction' ? atual.fractionUnit || atual.unit : atual.unit;
        const livre = available(atual, unitType);
        if (livre <= 0) { avisos.push({ nome, pedido: anterior.quantity, incluido: 0, unidade, motivo: 'sem_estoque' }); continue; }
        const quantidade = Math.min(anterior.quantity, livre);
        if (quantidade < anterior.quantity) avisos.push({ nome, pedido: anterior.quantity, incluido: quantidade, unidade, motivo: 'ajustado' });
        itens.push({ productId: atual, quantity: quantidade, unitType });
    }
    return { itens, avisos };
};
