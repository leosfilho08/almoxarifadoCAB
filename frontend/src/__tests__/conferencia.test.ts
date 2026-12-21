import { describe, it, expect } from 'vitest';
import { filtrarConferencia, quantidadeEscrita, rotuloDecisao, linhaParaPlanilha } from '../lib/conferencia';
import type { ConferenceItem } from '../lib/api';

const base = { page: 1, brand: '', spec: '', quantity: 1, unit: 'un', pack: '', mark: '', note: '', check: '', productId: null, confirmedQuantity: null, userNote: '', produto: null, sugestoes: [] };
const itens: ConferenceItem[] = [
    { ...base, ref: 1, name: 'Saco de lixo Clean + Leve', spec: '55x65 cm, preto', quantity: 12, unit: 'rolo', pack: 'rolo c/ 100 sacos', decision: 'Pendente' },
    { ...base, ref: 2, name: 'Água sanitária', brand: 'Olimpo', spec: '5 L', quantity: 4, decision: 'Vinculado', productId: 'p1', produto: { id: 'p1', name: 'Água sanitária Olimpo 5L', unit: 'un', quantity: 9, looseQuantity: 0, category: 'Limpeza' } },
    { ...base, ref: 3, name: 'Luva multiuso', check: 'Número ilegível', decision: 'Pendente' },
    { ...base, ref: 4, name: 'Jante', decision: 'Novo' },
];
const f = (o: object) => filtrarConferencia(itens, { busca: '', decisao: '', soDuvidas: false, ...o }).map((i) => i.ref);

describe('conferência de lista', () => {
    it('filtra por situação, dúvida e busca sem acento', () => {
        expect(f({ decisao: 'Pendente' })).toEqual([1, 3]);
        expect(f({ soDuvidas: true })).toEqual([3]);
        expect(f({ busca: 'agua olimpo' })).toEqual([2]);
        expect(f({ busca: 'água sanitária 5l' })).toEqual([2]);   // acha também pelo nome do produto vinculado
        expect(f({ busca: 'preto' })).toEqual([1]);
        expect(f({})).toEqual([1, 2, 3, 4]);
    });
    it('escreve a quantidade como estava no papel', () => {
        expect(quantidadeEscrita(itens[0])).toBe('12 rolo (rolo c/ 100 sacos)');
        expect(quantidadeEscrita(itens[1])).toBe('4 un');
        expect(rotuloDecisao('Novo')).toBe('Item novo');
    });
    it('exporta com o produto vinculado e o saldo do sistema', () => {
        const l = linhaParaPlanilha(itens[1]);
        expect(l[2]).toBe('Água sanitária'); expect(l[9]).toBe('Água sanitária Olimpo 5L'); expect(l[10]).toBe(9);
        expect(linhaParaPlanilha(itens[0])[9]).toBe('');
    });
});
