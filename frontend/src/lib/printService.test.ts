import { describe, expect, it, vi } from 'vitest';
import { serviceHtml } from './printService';
import { serviceStatus, addDays } from './serviceTypes';

vi.stubGlobal('window', { location: { origin: 'http://gap.local' } });

const base: any = { number: 'RS-2026-0001', type: 'elevador', status: 'Rascunho', title: '', serviceDate: '2026-12-10T00:00:00.000Z', cost: 0, summary: '<script>x</script>', checklist: [], items: [], pendings: [], photos: [{ image: 'javascript:1', caption: '' }] };

describe('relatório de serviço', () => {
    it('escapa o texto, ignora imagem inválida e marca o rascunho', () => {
        const html = serviceHtml(base);
        expect(html).not.toContain('<script>');
        expect(html).not.toContain('javascript:1');
        expect(html).toContain('RASCUNHO');
        expect(html).toContain('10/12/2026');
    });
    it('calcula a situação do próximo serviço', () => {
        expect(addDays('2026-12-23', 30)).toBe('2027-01-22');
        expect(serviceStatus('2026-12-20', '2026-12-23').tone).toBe('danger');
        expect(serviceStatus('2026-12-28T00:00:00.000Z', '2026-12-23').tone).toBe('warning');
        expect(serviceStatus('2027-03-01', '2026-12-23').tone).toBe('success');
    });
});
