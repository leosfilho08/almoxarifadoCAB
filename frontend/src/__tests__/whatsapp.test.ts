import { describe, it, expect } from 'vitest';
import { numeroWhatsapp, linkWhatsappPedido } from '../lib/whatsapp';

describe('Aviso pelo WhatsApp', () => {
    it('normaliza o número brasileiro', () => {
        expect(numeroWhatsapp('(81) 99876-5432')).toBe('5581998765432');
        expect(numeroWhatsapp('ramal 230')).toBe('');
    });
    it('usa o telefone do usuário ou o contato informado no pedido pelo QR', () => {
        const base = { id: 'x52935f', sectorId: { name: 'Secretaria' }, items: [{ productId: { name: 'Papel A4' }, quantity: 2 }] };
        expect(linkWhatsappPedido({ ...base, createdBy: { phone: '81998765432' } })).toMatch(/^https:\/\/wa\.me\/5581998765432\?text=/);
        expect(linkWhatsappPedido({ ...base, requesterContact: '(81) 98888-7777' })).toMatch(/wa\.me\/5581988887777/);
        expect(linkWhatsappPedido({ ...base, requesterContact: 'ramal 230' })).toBe('');
    });
    it('a mensagem vai codificada no link, com o número do pedido', () => {
        const link = linkWhatsappPedido({ id: 'abc52935f', items: [], createdBy: { phone: '81998765432' } });
        expect(decodeURIComponent(link.split('text=')[1])).toContain('#52935F');
    });
});
