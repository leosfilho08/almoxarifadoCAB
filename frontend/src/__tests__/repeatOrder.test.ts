import { describe, it, expect } from 'vitest';
import { repetirPedido } from '../lib/repeatOrder';

const p = (id: string, quantity: number, extra: any = {}) => ({ id, name: `Produto ${id}`, unit: 'Pacote', quantity, looseQuantity: 0, reservedUnits: 0, ...extra }) as any;

describe('Repetir pedido', () => {
    it('repete os itens quando há estoque', () => {
        const r = repetirPedido([{ productId: { id: 'a' }, quantity: 3 }], [p('a', 10)]);
        expect(r.itens).toHaveLength(1);
        expect(r.itens[0].quantity).toBe(3);
        expect(r.avisos).toEqual([]);
    });
    it('ajusta ao disponível e avisa', () => {
        const r = repetirPedido([{ productId: { id: 'a' }, quantity: 8 }], [p('a', 5)]);
        expect(r.itens[0].quantity).toBe(5);
        expect(r.avisos[0]).toMatchObject({ motivo: 'ajustado', pedido: 8, incluido: 5 });
    });
    it('desconta o que está reservado para outros pedidos', () => {
        const r = repetirPedido([{ productId: { id: 'a' }, quantity: 8 }], [p('a', 10, { reservedUnits: 6 })]);
        expect(r.itens[0].quantity).toBe(4);
    });
    it('deixa de fora sem estoque e produto inativo, com aviso', () => {
        const r = repetirPedido(
            [{ productId: { id: 'a' }, quantity: 2 }, { productId: { id: 'b' }, quantity: 1 }, { productId: { id: 'z' }, quantity: 1 }],
            [p('a', 0), p('b', 5, { isActive: false })],
        );
        expect(r.itens).toHaveLength(0);
        expect(r.avisos.map((a) => a.motivo)).toEqual(['sem_estoque', 'inativo', 'inativo']);
    });
    it('mantém a unidade fracionada', () => {
        const papel = p('f', 2, { fractionUnit: 'Folha', unitsPerPack: 50 });
        const r = repetirPedido([{ productId: { id: 'f' }, quantity: 30, unitType: 'fraction' }], [papel]);
        expect(r.itens[0]).toMatchObject({ quantity: 30, unitType: 'fraction' });
    });
});
