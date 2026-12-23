import { describe, expect, it, vi } from 'vitest';
import { termHtml } from './printTerm';
import { todayISO } from './format';
import type { Term } from './api';

const termo: Term = {
    id: '1', number: 'TR-2026-0001', type: 'responsavel', holderName: 'Ana <Lima>', declaration: 'Declaro.', createdAt: '2026-12-20T12:00:00Z',
    items: [{ patrimonyId: 'a', tagNumber: '401', name: 'Mesa', quantity: 2, status: 'Ativo' }],
};

// o cabeçalho do relatório monta o endereço do logo a partir do navegador
vi.stubGlobal('window', { location: { origin: 'http://gap.local' } });

describe('termo de responsabilidade', () => {
    it('escapa nomes e deixa linha para assinar quando não há assinatura', () => {
        const html = termHtml(termo);
        expect(html).toContain('Ana &lt;Lima&gt;');
        expect(html).not.toContain('alt="assinatura"');
        expect(html).toContain('<b>2</b> bem(ns)');
    });
    it('imprime a assinatura colhida na tela e recusa conteúdo que não seja imagem', () => {
        const assinado = { ...termo, signedAt: '2026-12-21T12:00:00Z', signerName: 'Ana', signature: 'data:image/png;base64,AAAA' };
        expect(termHtml(assinado)).toContain('alt="assinatura"');
        expect(termHtml({ ...assinado, signature: 'javascript:alert(1)' })).not.toContain('javascript:');
    });
    it('a data de hoje segue o relógio local', () => {
        expect(todayISO(new Date(2026, 11, 23, 23, 30))).toBe('2026-12-23');
    });
});
