import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ErrorBoundary } from './ErrorBoundary';

describe('ErrorBoundary', () => {
    it('sem erro, mostra a tela normalmente', () => {
        const html = renderToStaticMarkup(<ErrorBoundary><p>conteúdo</p></ErrorBoundary>);
        expect(html).toContain('conteúdo');
        expect(html).not.toContain('encontrou um problema');
    });
    it('guarda o erro recebido do React', () => {
        expect(ErrorBoundary.getDerivedStateFromError(new Error('boom'))).toEqual({ erro: expect.any(Error) });
    });
    it('com erro, mostra aviso amigável (menu e sessão continuam fora da caixa)', () => {
        const b = new ErrorBoundary({ children: null });
        b.state = { erro: new Error("Cannot read properties of undefined (reading 'x')") };
        const html = renderToStaticMarkup(<>{b.render()}</>);
        expect(html).toContain('Esta tela encontrou um problema');
        expect(html).toContain('reading &#x27;x&#x27;');
        expect(html).toContain('role="alert"');
    });
});
