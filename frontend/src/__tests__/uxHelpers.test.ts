import { describe, it, expect } from 'vitest';
import { pluralizeUnit, qtyUnit, describeItem } from '../lib/units';
import { plural } from '../lib/format';
import { stockStatus, minStockOf } from '../lib/stock';
import { orderNo, shortItems } from '../lib/orders';
import type { Order, Product } from '../types';

const prod = (over: Partial<Product> = {}): Product => ({ id: 'p1', name: 'Papel', description: '', quantity: 10, unit: 'Pacote', ...over } as Product);

describe('plurais na interface', () => {
    it('pluraliza nomes de unidade comuns e mantém siglas', () => {
        expect(pluralizeUnit('Caixa')).toBe('Caixas');
        expect(pluralizeUnit('Galão')).toBe('Galões');
        expect(pluralizeUnit('Par')).toBe('Pares');
        expect(pluralizeUnit('Pacote c/ 50')).toBe('Pacotes c/ 50');
        expect(pluralizeUnit('UND')).toBe('UND');
        expect(pluralizeUnit('un.')).toBe('un.');
    });
    it('concorda com a quantidade (1 e frações no singular)', () => {
        expect(qtyUnit(1, 'Caixa')).toBe('1 Caixa');
        expect(qtyUnit(2, 'Caixa')).toBe('2 Caixas');
        expect(qtyUnit(0, 'Caixa')).toBe('0 Caixas');
        expect(describeItem(prod({ fractionUnit: 'Folha', unitsPerPack: 500 }), 5, 'fraction')).toBe('5 Folhas');
        expect(plural(1, 'item', 'itens')).toBe('1 item');
        expect(plural(3, 'item', 'itens')).toBe('3 itens');
    });
});

describe('estoque baixo: uma regra só (ponto de reposição ou limite geral)', () => {
    it('usa o ponto de reposição do produto e, sem ele, o limite geral', () => {
        expect(minStockOf(prod({ reorderPoint: 5 }), 20)).toBe(5);
        expect(minStockOf(prod(), 20)).toBe(20);
        expect(stockStatus(prod({ quantity: 5, reorderPoint: 5 }), 20)).toBe('low');
        expect(stockStatus(prod({ quantity: 6, reorderPoint: 5 }), 20)).toBe('ok');
        expect(stockStatus(prod({ quantity: 0 }), 20)).toBe('out');
    });
    it('desconta o que está reservado para pedidos ainda não entregues', () => {
        expect(stockStatus(prod({ quantity: 10, reorderPoint: 5, reservedUnits: 6 } as any), 20)).toBe('low');
        expect(stockStatus(prod({ quantity: 3, reservedUnits: 3 } as any), 20)).toBe('out');
    });
    it('limite 0 desliga o alerta', () => {
        expect(stockStatus(prod({ quantity: 1 }), 0)).toBe('ok');
    });
});

describe('pedidos', () => {
    it('mostra o número sequencial e, sem ele, o código curto', () => {
        expect(orderNo({ id: 'abcdef123456', number: 42 })).toBe('#42');
        expect(orderNo({ id: 'abcdef123456' })).toBe('#123456');
    });
    it('aponta itens que o disponível (físico − reservado) não cobre', () => {
        const p = prod({ quantity: 4, reservedUnits: 3 } as any);
        const order = { id: 'o1', items: [{ productId: p, quantity: 2, unitType: 'pack' }] } as unknown as Order;
        expect(shortItems(order, new Map([[p.id, p]]))).toHaveLength(1);
        const ok = { id: 'o2', items: [{ productId: p, quantity: 1, unitType: 'pack' }] } as unknown as Order;
        expect(shortItems(ok, new Map([[p.id, p]]))).toHaveLength(0);
    });
});
