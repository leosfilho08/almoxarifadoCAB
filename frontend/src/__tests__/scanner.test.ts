import { describe, it, expect } from 'vitest';
import { aceitarLeitura, limparLeitura, cameraDisponivel } from '../lib/scanner';

describe('leitor de câmera', () => {
    it('só libera a câmera em endereço seguro e com suporte do navegador', () => {
        expect(cameraDisponivel({ isSecureContext: true, navigator: { mediaDevices: { getUserMedia: () => {} } } })).toBe(true);
        expect(cameraDisponivel({ isSecureContext: false, navigator: { mediaDevices: { getUserMedia: () => {} } } })).toBe(false);
        expect(cameraDisponivel({ isSecureContext: true, navigator: {} })).toBe(false);
    });
    it('não conta o mesmo código duas vezes seguidas, mas aceita outro ou o mesmo depois de um tempo', () => {
        const u = { codigo: '789', em: 1000 };
        expect(aceitarLeitura('789', u, 1500)).toBe(false);
        expect(aceitarLeitura('123', u, 1500)).toBe(true);
        expect(aceitarLeitura('789', u, 3500)).toBe(true);
        expect(aceitarLeitura('', null, 0)).toBe(false);
        expect(aceitarLeitura('789', null, 0)).toBe(true);
    });
    it('código de barras fica só com dígitos; QR Code e texto ficam como vieram', () => {
        expect(limparLeitura(' 7891000 100103 ')).toBe('7891000100103');
        expect(limparLeitura('https://www.sefaz.pe.gov.br/nfce?p=123|2|1')).toBe('https://www.sefaz.pe.gov.br/nfce?p=123|2|1');
        expect(limparLeitura('PAT-867')).toBe('PAT-867');
    });
});
