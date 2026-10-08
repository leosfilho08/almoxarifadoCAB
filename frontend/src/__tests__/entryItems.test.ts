import { describe, it, expect } from 'vitest';
import { montarItensParaSalvar } from '../lib/entryItems';

describe('Itens da nota enviados ao servidor', () => {
    it('envia a unidade da compra fracionada (339 g não podem virar 339 kg)', () => {
        const r = montarItensParaSalvar([{ productId: { id: 'a' }, quantity: 339, price: 29.5, unitType: 'fraction' }]);
        expect(r).toEqual([{ productId: 'a', quantity: 339, price: 29.5, unitType: 'fraction' }]);
    });
    it('sem unidade informada, usa a unidade de estoque', () => {
        expect(montarItensParaSalvar([{ productId: { id: 'b' }, quantity: 2, price: 10 }])[0].unitType).toBe('pack');
    });
    it('ignora linhas sem produto', () => {
        expect(montarItensParaSalvar([{ productId: null, quantity: 1, price: 1 }])).toEqual([]);
    });
});
