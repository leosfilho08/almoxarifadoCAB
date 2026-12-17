const test = require('node:test');
const assert = require('node:assert/strict');
const { lookupCnpj, _reiniciarDescanso } = require('../utils/cnpjLookup');

const CNPJ = '11.222.333/0001-81';
const resp = (status, corpo) => ({ status, ok: status >= 200 && status < 300, json: async () => corpo });
const BRASIL_OK = { razao_social: 'PAPELARIA AURORA LTDA', nome_fantasia: 'Aurora', descricao_tipo_de_logradouro: 'RUA', logradouro: 'DA AURORA', numero: '120', bairro: 'BOA VISTA', municipio: 'RECIFE', uf: 'PE', ddd_telefone_1: '8133331111', email: 'A@A.COM' };
const CNPJA_OK = { company: { name: 'PAPELARIA AURORA LTDA' }, alias: 'Aurora', address: { street: 'Rua da Aurora', number: '120', district: 'Boa Vista', city: 'Recife', state: 'PE' }, phones: [{ area: 81, number: '33331111' }], emails: [{ address: 'a@a.com' }] };

const comFetch = async (impl, fn) => {
    const original = global.fetch; const chamadas = [];
    global.fetch = async (url, opts) => { chamadas.push({ url: String(url), opts }); return impl(String(url), opts); };
    _reiniciarDescanso();
    try { return await fn(chamadas); } finally { global.fetch = original; }
};

test('BrasilAPI responde: usa ela e manda User-Agent', async () => {
    await comFetch(async () => resp(200, BRASIL_OK), async (c) => {
        const r = await lookupCnpj(CNPJ);
        assert.equal(r.found, true); assert.equal(r.fonte, 'BrasilAPI');
        assert.equal(r.address, 'RUA DA AURORA, 120, BOA VISTA, RECIFE, PE');
        assert.equal(r.phone, '(81) 3333-1111'); assert.equal(r.email, 'a@a.com');
        assert.match(c[0].opts.headers['User-Agent'], /GAP-CAB/);
        assert.equal(c.length, 1);
    });
});

test('BrasilAPI dá 403: cai para o CNPJá e preenche o endereço', async () => {
    await comFetch(async (url) => (url.includes('brasilapi') ? resp(403, {}) : resp(200, CNPJA_OK)), async (c) => {
        const r = await lookupCnpj(CNPJ);
        assert.equal(r.found, true); assert.equal(r.fonte, 'CNPJá');
        assert.equal(r.address, 'Rua da Aurora, 120, Boa Vista, Recife, PE');
        assert.equal(r.tradeName, 'Aurora'); assert.equal(r.phone, '(81) 3333-1111');
        assert.ok(c[1].url.endsWith('/v2/establishments/11222333000181'));
        assert.equal(c[1].opts.headers.Authorization, undefined); // acesso público: sem Authorization
    });
});

test('fonte que recusou (403/429) descansa e não é consultada de novo logo em seguida', async () => {
    await comFetch(async (url) => (url.includes('brasilapi') ? resp(403, {}) : resp(200, CNPJA_OK)), async (c) => {
        await lookupCnpj(CNPJ); await lookupCnpj('44.555.666/0001-02');
        assert.equal(c.filter((x) => x.url.includes('brasilapi')).length, 1);
        assert.equal(c.filter((x) => x.url.includes('cnpja')).length, 2);
    });
});

test('ReceitaWS: status ERROR no corpo conta como "não existe" e limite conta como falha', async () => {
    await comFetch(async (url) => (url.includes('receitaws') ? resp(200, { status: 'ERROR', message: 'CNPJ inválido' }) : resp(404, {})), async () => {
        const r = await lookupCnpj(CNPJ);
        assert.equal(r.found, false); assert.match(r.message, /não encontrado/);
    });
    await comFetch(async (url) => (url.includes('receitaws') ? resp(200, { status: 'ERROR', message: 'Too many requests, please try again later.' }) : resp(500, {})), async () => {
        const r = await lookupCnpj(CNPJ);
        assert.match(r.message, /indispon/); assert.match(r.message, /ReceitaWS: limite/);
    });
});

test('todas recusam: mensagem lista cada fonte e o código (ajuda a achar bloqueio de rede)', async () => {
    await comFetch(async () => resp(403, {}), async () => {
        const r = await lookupCnpj(CNPJ);
        assert.equal(r.found, false);
        assert.match(r.message, /indispon/); assert.match(r.message, /BrasilAPI: HTTP 403/); assert.match(r.message, /CNPJá: HTTP 403/);
    });
});

test('sem internet em todas as fontes: mensagem de falta de conexão', async () => {
    await comFetch(async () => { throw new Error('ENOTFOUND'); }, async () => {
        const r = await lookupCnpj(CNPJ);
        assert.match(r.message, /sem internet/);
    });
});

test('CNPJ inválido nem sai para a internet; CNPJ_LOOKUP_ONLY limita a uma fonte', async () => {
    await comFetch(async () => resp(200, BRASIL_OK), async (c) => {
        assert.equal((await lookupCnpj('123')).found, false); assert.equal(c.length, 0);
        process.env.CNPJ_LOOKUP_ONLY = 'cnpja';
        try { await lookupCnpj(CNPJ); } finally { delete process.env.CNPJ_LOOKUP_ONLY; }
        assert.equal(c.length, 1); assert.ok(c[0].url.includes('cnpja'));
    });
});
