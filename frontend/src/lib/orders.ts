import type { Order, Product, UnitType } from '../types';
import { shortId } from './format';
import { available } from './units';

/**
 * Número do pedido para exibição: sequencial ("#42") quando o servidor já numerou;
 * pedidos antigos sem número continuam com o código curto ("#1132C9").
 */
export const orderNo = (order?: Pick<Order, 'id'> & { number?: number } | null) =>
    order?.number ? `#${order.number}` : `#${shortId(order?.id)}`;

/** Itens do pedido que o disponível (físico − reservado) não cobre — para avisar antes de autorizar. */
export const shortItems = (order: Order, productById: Map<string, Product>) => order.items.filter((i) => {
    const p = i.productId && productById.get(i.productId.id);
    if (!p) return true;
    const ut = ((i.unitType as UnitType) || 'pack');
    return i.quantity > available(p, ut === 'fraction' ? 'fraction' : 'pack');
});
