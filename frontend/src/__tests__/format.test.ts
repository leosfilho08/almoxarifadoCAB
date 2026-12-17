import { describe, it, expect } from 'vitest';
import { parseValorBR, dentroDaFaixa } from '../lib/format';

describe('parseValorBR', () => {
    it('formatos comuns', () => {
        expect(parseValorBR('1.234,56')).toBe(1234.56);
        expect(parseValorBR('1234,5')).toBe(1234.5);
        expect(parseValorBR('R$ 80')).toBe(80);
        expect(parseValorBR('80.5')).toBe(80.5);
        expect(parseValorBR('1.000')).toBe(1000);
    });
    it('vazio e inválido viram null', () => {
        expect(parseValorBR('')).toBeNull(); expect(parseValorBR('abc')).toBeNull(); expect(parseValorBR('-5')).toBeNull();
    });
});
describe('dentroDaFaixa', () => {
    it('limites vazios não restringem; extremos entram', () => {
        expect(dentroDaFaixa(10, null, null)).toBe(true);
        expect(dentroDaFaixa(10, 10, 10)).toBe(true);
        expect(dentroDaFaixa(9.99, 10, null)).toBe(false);
        expect(dentroDaFaixa(10.01, null, 10)).toBe(false);
    });
});
