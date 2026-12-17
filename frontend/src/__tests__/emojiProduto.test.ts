import { describe, it, expect } from 'vitest';
import { emojiDoProduto } from '../lib/emojiProduto';

describe('emoji provisório do produto', () => {
    it('acha pelo nome, ignorando acento e maiúsculas', () => {
        expect(emojiDoProduto('CAFÉ TORRADO 500g')).toBe('☕');
        expect(emojiDoProduto('Papel higiênico folha dupla')).toBe('🧻');
        expect(emojiDoProduto('Lápis preto nº 2')).toBe('✏️');
        expect(emojiDoProduto('Pincel Atômico Pilot azul')).toBe('🖍️');
    });
    it('a regra mais específica vence', () => {
        expect(emojiDoProduto('Papel higienico')).toBe('🧻');
        expect(emojiDoProduto('Papel sulfite A4')).toBe('📄');
    });
    it('não confunde parte de palavra', () => {
        expect(emojiDoProduto('Salada')).toBe('');
        expect(emojiDoProduto('Casal de talheres')).toBe('');
    });
    it('sem pista no nome usa a categoria; sem nada, vazio', () => {
        expect(emojiDoProduto('Item 3715', 'Material de Limpeza')).toBe('🧴');
        expect(emojiDoProduto('Item 3715', 'Geral')).toBe('');
    });
});
