import { describe, it, expect } from 'vitest';
import { sugerirFracao, descreverFracao } from '../lib/fractionSuggest';

describe('sugestão de retirada fracionada', () => {
    it('sugere gramas para quilo e mililitros para litro, ignorando acento e caixa', () => {
        expect(sugerirFracao('Quilo')).toEqual({ fractionUnit: 'Grama', unitsPerPack: 1000 });
        expect(sugerirFracao('LITRO')?.fractionUnit).toBe('Mililitro');
        expect(sugerirFracao('Dúzia')?.unitsPerPack).toBe(12);
    });
    it('não inventa sugestão para unidade desconhecida', () => {
        expect(sugerirFracao('Galão')).toBeNull();
        expect(sugerirFracao('')).toBeNull();
    });
    it('descreve a relação de forma genérica', () => {
        expect(descreverFracao('Rolo', 'Metro', 50)).toBe('1 Rolo = 50 Metro');
        expect(descreverFracao('Quilo', 'Grama', 1000)).toBe('1 Quilo = 1.000 Grama');
    });
});
