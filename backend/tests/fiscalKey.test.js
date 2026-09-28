const { test, describe } = require('node:test');
const assert = require('node:assert');
const { parseKey, extractKey, isValidKey, checkDigit } = require('../utils/fiscalKey');

const montar = (base) => base + checkDigit(base);
const chaveCupom = montar('26' + '2609' + '01752051000302' + '65' + '040' + '000097311' + '1' + '13410475');

describe('Chave de acesso do cupom fiscal', () => {
    test('lê os dados do documento', () => {
        const r = parseKey(chaveCupom);
        assert.strictEqual(r.ok, true);
        assert.strictEqual(r.documentType, 'NFC-e');
        assert.strictEqual(r.number, '97311');
        assert.strictEqual(r.series, '40');
        assert.strictEqual(r.state, 'PE');
        assert.strictEqual(r.cnpjFormatted, '01.752.051/0003-02');
        assert.strictEqual(r.issueMonth, '2026-09');
    });

    test('extrai a chave do link do QR Code', () => {
        assert.strictEqual(extractKey(`http://nfce.sefaz.pe.gov.br/consulta?p=${chaveCupom}|2|1|1|ABC`), chaveCupom);
        assert.strictEqual(extractKey(`https://x/y?chNFe=${chaveCupom}`), chaveCupom);
        assert.strictEqual(extractKey(chaveCupom.replace(/(.{4})/g, '$1 ')), chaveCupom, 'aceita com espaços');
    });

    test('recusa chave com dígito verificador errado', () => {
        const errada = chaveCupom.slice(0, 43) + ((Number(chaveCupom[43]) + 1) % 10);
        assert.strictEqual(isValidKey(errada), false);
        assert.match(parseKey(errada).message, /dígito verificador/);
    });

    test('mensagem clara quando não há chave no texto', () => {
        assert.match(parseKey('cupom do mercado').message, /44 dígitos/);
    });

    test('NF-e (modelo 55) é reconhecida', () => {
        const nfe = montar('26' + '2601' + '13126456000113' + '55' + '001' + '000000123' + '1' + '00000001');
        assert.strictEqual(parseKey(nfe).documentType, 'NF-e');
    });
});
