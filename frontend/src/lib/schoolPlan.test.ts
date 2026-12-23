import { describe, expect, it } from 'vitest';
import { findRoom, roomLabel, schoolPlans } from './schoolPlan';

const nome = (t: string) => { const r = findRoom(t); return r ? roomLabel(r.floor, r.room) : null; };

describe('salas do colégio', () => {
    it('acha a sala pelo que foi digitado', () => {
        expect(nome('sala 4')).toBe('Sala 4º ano · 1º andar');
        expect(nome('Sala 7')).toBe('Sala 7º ano · 1º andar');
        expect(nome('recepcao')).toBe('Recepção · Térreo');
        expect(nome('I.S. fem. · 1º andar')).toBe('I.S. fem. · 1º andar');
    });
    it('não chuta quando serve para mais de uma', () => {
        expect(nome('sala 1')).toBeNull();
        expect(nome('I.S. fem.')).toBeNull();
    });
    it('marca as salas dos itens e separa o que não achou', () => {
        const p = schoolPlans([{ location: 'sala 4' }, { location: 'sala 5' }, { location: 'quadra' }]);
        expect(p.served).toBe(2);
        expect(p.unknown).toEqual(['quadra']);
    });
});
