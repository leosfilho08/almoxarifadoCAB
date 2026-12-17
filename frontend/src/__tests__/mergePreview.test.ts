import { describe, it, expect } from 'vitest';
import { previaMesclagem } from '../lib/mergePreview';

const p = (o: any) => ({ id: 'x', name: 'n', unit: 'Unidade', quantity: 0, looseQuantity: 0, fractionUnit: '', unitsPerPack: 1, ...o } as any);
const notas = (m: Record<string, string[]>) => (id: string) => new Set(m[id] || []);

describe('prévia da mesclagem de produtos', () => {
    it('soma o estoque e junta as notas dos dois cadastros', () => {
        const a = p({ id: 'a', quantity: 2 }); const b = p({ id: 'b', quantity: 3 });
        const r = previaMesclagem(a, b, notas({ a: ['nf1'], b: ['nf2', 'nf3'] }));
        expect(r).toMatchObject({ mesmaUnidade: true, quantity: 5, notasFinal: 3 });
    });
    it('a mesma nota citada pelos dois conta uma vez', () => {
        const r = previaMesclagem(p({ id: 'a' }), p({ id: 'b' }), notas({ a: ['nf1'], b: ['nf1'] }));
        expect(r.notasFinal).toBe(1);
    });
    it('soma avulsos de embalagens abertas (2 pct + 30 fl) + (1 pct + 40 fl) = 4 pct + 20 fl', () => {
        const f = { unit: 'Pacote', fractionUnit: 'Folha', unitsPerPack: 50 };
        const r = previaMesclagem(p({ ...f, id: 'a', quantity: 2, looseQuantity: 30 }), p({ ...f, id: 'b', quantity: 1, looseQuantity: 40 }), notas({}));
        expect(r).toMatchObject({ quantity: 4, looseQuantity: 20 });
    });
    it('unidades diferentes não somam (a mesclagem é bloqueada)', () => {
        const r = previaMesclagem(p({ id: 'a', unit: 'Unidade', quantity: 2 }), p({ id: 'b', unit: 'Caixa', quantity: 3 }), notas({}));
        expect(r.mesmaUnidade).toBe(false);
        expect(r.quantity).toBe(2);
    });
});
