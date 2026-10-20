import { describe, it, expect } from 'vitest';
import { similarity, findSimilar } from '../lib/similar';

describe('Aviso de produto parecido', () => {
    it('reconhece o mesmo produto escrito de outro jeito', () => {
        expect(similarity('ABRACADEIRA NYLON 3,6X150 C/90 FLEX', 'Abraçadeira de Nylon 3,6 x 150mm')).toBeGreaterThanOrEqual(0.5);
        expect(similarity('ESTOPA BRANCA LIMPEZA INDUSTRIAL', 'Estopa branca')).toBeGreaterThanOrEqual(0.5);
    });
    it('não confunde produtos diferentes', () => {
        expect(similarity('MASCARA TRIPLA CELAST BR', 'Papel higiênico')).toBeLessThan(0.2);
    });
    it('ignora acentos e maiúsculas', () => {
        expect(similarity('ÁLCOOL GEL', 'alcool gel')).toBe(1);
    });
    it('lista os parecidos em ordem de semelhança', () => {
        const lista = [
            { id: '1', name: 'Estopa branca' },
            { id: '2', name: 'Papel A4' },
            { id: '3', name: 'Estopa colorida' },
        ];
        const r = findSimilar('ESTOPA BRANCA 1KG', lista);
        expect(r[0].item.id).toBe('1');
        expect(r.find((x) => x.item.id === '2')).toBeUndefined();
    });
    it('nomes muito curtos não disparam aviso', () => {
        expect(findSimilar('ab', [{ name: 'abc' }])).toEqual([]);
    });
});
