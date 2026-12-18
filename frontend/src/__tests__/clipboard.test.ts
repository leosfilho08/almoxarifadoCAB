import { describe, it, expect, vi, afterEach } from 'vitest';
import { copiarTexto } from '../lib/clipboard';

afterEach(() => vi.unstubAllGlobals());

describe('copiarTexto (link do setor)', () => {
    it('usa a área de transferência do navegador quando a página é segura (https)', async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        vi.stubGlobal('navigator', { clipboard: { writeText } });
        vi.stubGlobal('window', { isSecureContext: true });
        expect(await copiarTexto('https://192.168.1.254:3443/solicitar/abc')).toBe(true);
        expect(writeText).toHaveBeenCalledWith('https://192.168.1.254:3443/solicitar/abc');
    });
    it('em http (sem clipboard) cai no plano B com textarea + execCommand', async () => {
        const ta: any = { style: {}, setAttribute: vi.fn(), select: vi.fn(), setSelectionRange: vi.fn() };
        const doc = { createElement: vi.fn(() => ta), body: { appendChild: vi.fn(), removeChild: vi.fn() }, execCommand: vi.fn(() => true) };
        vi.stubGlobal('navigator', {});
        vi.stubGlobal('window', { isSecureContext: false });
        vi.stubGlobal('document', doc);
        expect(await copiarTexto('http://x/solicitar/abc')).toBe(true);
        expect(ta.value).toBe('http://x/solicitar/abc');
        expect(doc.execCommand).toHaveBeenCalledWith('copy');
    });
    it('devolve false quando nada funciona', async () => {
        vi.stubGlobal('navigator', {});
        vi.stubGlobal('window', { isSecureContext: false });
        vi.stubGlobal('document', { createElement: () => { throw new Error('sem dom'); } });
        expect(await copiarTexto('x')).toBe(false);
    });
});
