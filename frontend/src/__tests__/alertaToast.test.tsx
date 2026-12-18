import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AlertaToast } from '../components/NotificationBell';

describe('balão de alerta (nova solicitação de compra)', () => {
    it('mostra título, mensagem e os botões Abrir e Fechar', () => {
        const html = renderToStaticMarkup(<AlertaToast visivel titulo="Nova solicitação de compra SC-2026-0009" mensagem="Cabo de rede (3 un) — Ana · TI" onAbrir={() => {}} onFechar={() => {}} />);
        expect(html).toContain('role="alert"');
        expect(html).toContain('SC-2026-0009');
        expect(html).toContain('Cabo de rede');
        expect(html).toContain('>Abrir<'); expect(html).toContain('>Fechar<');
    });
    it('avisa quantos outros avisos ficaram no sino', () => {
        expect(renderToStaticMarkup(<AlertaToast visivel titulo="t" mensagem="m" extra={2} onAbrir={() => {}} onFechar={() => {}} />)).toContain('e mais 2 avisos');
    });
});
