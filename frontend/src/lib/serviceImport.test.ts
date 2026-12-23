import { describe, expect, it } from 'vitest';
import { importClimate, mapMonths, parseMapBackup } from './serviceImport';

const backup = JSON.stringify({ app: 'cab-climatizacao', data: {
    floors: [{ id: 'f1', name: 'Térreo' }], rooms: [{ id: 'r1', name: 'Recepção' }],
    units: [{ id: 'u1', tag: 'AC-01', room: 'r1', floor: 'f1', brand: 'Gree', type: 'parede', btu: 12000 }, { id: 'u2', tag: 'AC-02', room: 'r1', floor: 'f1' }],
    logs: [
        { id: 'l1', unit: 'u1', date: '2026-12-05', kind: 'Preventiva', tech: 'João', checks: ['Filtros de ar limpos'], cost: '80' },
        { id: 'l2', unit: 'u1', date: '2026-11-05', kind: 'Limpeza', tech: 'Ana', checks: [] },
    ],
} });

describe('importação do mapa de climatização', () => {
    it('traz só o mês escolhido e aponta quem ficou sem atendimento', () => {
        const d = parseMapBackup(backup);
        expect(mapMonths(d)).toEqual(['2026-12', '2026-11']);
        const r = importClimate(d, '2026-12');
        expect(r.items).toHaveLength(1);
        expect(r.items[0]).toMatchObject({ identification: 'AC-01', location: 'Recepção · Térreo' });
        expect(r.items[0].description).toContain('Gree · Parede');
        expect(r.checklist.find((c) => c.item === 'Filtros de ar limpos')?.result).toBe('Conforme');
        expect(r.checklist.filter((c) => !c.result).length).toBe(6);
        expect(r.pendings[0].description).toContain('AC-02');
        expect(r).toMatchObject({ serviceDate: '2026-12-05', technician: 'João', cost: 80 });
    });
    it('recusa outro tipo de arquivo', () => { expect(() => parseMapBackup('{"a":1}')).toThrow(/mapa de climatização/); });
});
