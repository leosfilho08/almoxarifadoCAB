import { describe, expect, it } from 'vitest';
import { buildPlans, planSummary, planSvg } from './floorPlan';

const mapa = {
    floors: [{ id: 'f1', name: 'Térreo' }, { id: 'f2', name: '1º andar' }],
    rooms: [{ floor: 'f1', name: '<Sala>', x: 10, y: 10, w: 200, h: 120, kind: 'sala' }],
    units: [{ id: 'a', floor: 'f1', tag: 'AC-01', x: 50, y: 50 }, { id: 'b', floor: 'f1', tag: 'AC-02', x: 90, y: 50 }],
    logs: [{ unit: 'a', date: '2026-12-10' }, { unit: 'b', date: '2026-11-10' }],
};

describe('planta do relatório', () => {
    it('separa atendidos no mês e ignora pavimento sem aparelho', () => {
        const p = buildPlans(mapa, '2026-12');
        expect(p).toHaveLength(1);
        expect(p[0].units.map((u) => u.done)).toEqual([true, false]);
        expect(planSummary(p[0])).toBe('Térreo: 1 atendido(s) e 1 sem atendimento');
    });
    it('escapa nomes no SVG', () => {
        const svg = planSvg(buildPlans(mapa, '2026-12')[0]);
        expect(svg).toContain('&lt;Sala&gt;');
        expect(svg).not.toContain('<Sala>');
    });
});
