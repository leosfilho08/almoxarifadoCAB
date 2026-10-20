import { describe, it, expect } from 'vitest';
import { available, isFractionable, perPack, stockEquivalent, toPackQty, saiuDoEstoque, dataDaSaida } from '../lib/units';

const papel: any = { id: '1', name: 'Papel A4', unit: 'Pacote', fractionUnit: 'Folha', unitsPerPack: 50, quantity: 10, looseQuantity: 0, reservedUnits: 0 };

describe('Estoque na tela', () => {
    it('disponível em pacotes e em folhas', () => {
        expect(available(papel, 'pack')).toBe(10);
        expect(available(papel, 'fraction')).toBe(500);
    });
    it('desconta o que está reservado para outros pedidos', () => {
        const p = { ...papel, reservedUnits: 300 };
        expect(available(p, 'pack')).toBe(4);
        expect(available(p, 'fraction')).toBe(200);
    });
    it('nunca mostra disponível negativo', () => {
        expect(available({ ...papel, reservedUnits: 99999 }, 'fraction')).toBe(0);
    });
    it('converte frações para a unidade de estoque', () => {
        expect(isFractionable(papel)).toBe(true);
        expect(perPack(papel)).toBe(50);
        expect(toPackQty(papel, 25, 'fraction')).toBe(0.5);
        expect(stockEquivalent({ ...papel, quantity: 9, looseQuantity: 45 })).toBe(9.9);
    });
});

describe('Quando um pedido sai do estoque', () => {
    it('reservado e não retirado ainda não saiu', () => {
        expect(saiuDoEstoque({ status: 'Autorizado', stockMode: 'reserva' })).toBe(false);
    });
    it('depois da entrega, saiu na data da baixa', () => {
        const o = { status: 'Autorizado', stockMode: 'reserva', stockReleasedAt: '2026-10-05T10:00:00Z', authorizedAt: '2026-10-01T10:00:00Z' };
        expect(saiuDoEstoque(o)).toBe(true);
        expect(dataDaSaida(o).toISOString().slice(0, 10)).toBe('2026-10-05');
    });
    it('pedidos antigos (baixa na aprovação) contam pela data de autorização', () => {
        const o = { status: 'Autorizado', stockMode: 'baixa_na_aprovacao', authorizedAt: '2026-09-01T10:00:00Z' };
        expect(saiuDoEstoque(o)).toBe(true);
        expect(dataDaSaida(o).toISOString().slice(0, 10)).toBe('2026-09-01');
    });
    it('pendente ou negado nunca saiu', () => {
        expect(saiuDoEstoque({ status: 'Pendente' })).toBe(false);
        expect(saiuDoEstoque({ status: 'Negado' })).toBe(false);
    });
});
