import { describe, it, expect } from 'vitest';
import { pendenteDeEntrega, consolidarPendentes, diasAguardando } from '../lib/pendingDelivery';

const prod = (id: string, name: string, extra: any = {}) => ({ id, name, unit: 'Pacote', fractionUnit: 'Folha', unitsPerPack: 50, ...extra });
const ped = (o: any) => ({ id: 'x', status: 'Autorizado', stockMode: 'reserva', items: [], returns: [], sectorId: { name: 'Secretaria' }, createdAt: '2026-11-20T10:00:00Z', ...o } as any);
const DIA = 86400000;

describe('pedidos pendentes de entrega', () => {
    it('reservado e sem recebimento confirmado está pendente', () => {
        expect(pendenteDeEntrega(ped({}))).toBe(true);
    });
    it('já recebido, negado, pendente de autorização ou pedido antigo não entram', () => {
        expect(pendenteDeEntrega(ped({ receipt: { confirmedAt: '2026-11-21' } }))).toBe(false);
        expect(pendenteDeEntrega(ped({ status: 'Negado' }))).toBe(false);
        expect(pendenteDeEntrega(ped({ status: 'Pendente' }))).toBe(false);
        expect(pendenteDeEntrega(ped({ stockMode: 'baixa_na_aprovacao' }))).toBe(false);
        expect(pendenteDeEntrega(ped({ stockMode: undefined }))).toBe(false);
    });
    it('entrega aberta mas ainda sem confirmação continua pendente', () => {
        expect(pendenteDeEntrega(ped({ stockReleasedAt: '2026-11-22', deliveredAt: '2026-11-22' }))).toBe(true);
    });
    it('conta os dias de espera desde a autorização', () => {
        const agora = new Date('2026-11-26T12:00:00Z').getTime();
        expect(diasAguardando(ped({ authorizedAt: new Date(agora - 3 * DIA - 1000).toISOString() }), agora)).toBe(3);
    });
});

describe('lista de separação', () => {
    const papel = prod('p1', 'Papel A4');
    const cola = prod('p2', 'Cola', { fractionUnit: '', unitsPerPack: 1, unit: 'Unidade' });
    const agora = new Date('2026-11-26T12:00:00Z').getTime();
    it('soma o mesmo produto de vários pedidos e separa unidades diferentes', () => {
        const lista = consolidarPendentes([
            ped({ id: 'a', sectorId: { name: 'Eventos' }, authorizedAt: new Date(agora - 5 * DIA).toISOString(), items: [{ productId: papel, quantity: 2, unitType: 'pack' }, { productId: cola, quantity: 1 }] }),
            ped({ id: 'b', sectorId: { name: 'Secretaria' }, authorizedAt: new Date(agora - DIA).toISOString(), items: [{ productId: papel, quantity: 2, unitType: 'pack' }, { productId: papel, quantity: 10, unitType: 'fraction' }] }),
        ], agora);
        const p = lista.find((l) => l.produto === 'Papel A4')!;
        expect(p.quantidade).toBe('4 Pacotes + 10 Folhas');
        expect(p.pedidos).toBe(2);
        expect(p.setores).toEqual(['Eventos', 'Secretaria']);
        expect(p.maisAntigoDias).toBe(5);
        expect(lista.map((l) => l.produto)).toEqual(['Cola', 'Papel A4']);
    });
    it('ignora item sem produto', () => {
        expect(consolidarPendentes([ped({ items: [{ productId: null, quantity: 3 }] })])).toEqual([]);
    });
});
