const { test, describe } = require('node:test');
const assert = require('node:assert');
const c = require('../utils/cupomNfce');

const CHAVE = '26261212345678000199650010000012341000012345';
// Layout "clássico" das consultas públicas de NFC-e (tabela de itens com "Código / Qtde. / UN / Vl. Unit. / Vl. Total")
const PAGINA = `<html><body><div id="conteudo"><div class="txtTopo">PAPELARIA CENTRAL LTDA</div>
<div class="text">CNPJ: 12.345.678/0001-99 &nbsp; Rua das Flores, 10, Boa Vista, Recife, PE</div>
<table id="tabResult">
<tr><td><span class="txtTit">CANETA AZUL BIC</span><span class="RCod">&nbsp;(C&oacute;digo: 7891)</span></td><td><span class="Rqtd"><strong>Qtde.:</strong>10</span></td><td><span class="RUN"><strong>UN: </strong>UN</span></td><td><span class="RvlUnit"><strong>Vl. Unit.:</strong>&nbsp;1,50</span></td><td align="right">Vl. Total <span class="valor">15,00</span></td></tr>
<tr><td><span class="txtTit">PAPEL A4 500 FOLHAS</span><span class="RCod">&nbsp;(C&oacute;digo: 33)</span></td><td><span class="Rqtd"><strong>Qtde.:</strong>2,000</span></td><td><span class="RUN"><strong>UN: </strong>RS</span></td><td><span class="RvlUnit"><strong>Vl. Unit.:</strong>&nbsp;26,90</span></td><td align="right">Vl. Total <span class="valor">53,80</span></td></tr>
</table>
<div>Valor total R$ 68,80</div><div>Descontos R$ 0,00</div>
<div><strong>Emissão:</strong> 10/12/2026 14:35:10 &nbsp; Número: 1234 Série: 1</div>
<div>Chave de acesso 2626 1212 3456 7800 0199 6500 1000 0012 3410 0001 2345</div></div></body></html>`;

describe('Leitura do cupom (NFC-e)', () => {
    test('lê itens, emitente, totais, número e chave de uma página no layout comum', () => {
        const r = c.lerTexto(PAGINA);
        assert.strictEqual(r.itens.length, 2);
        assert.deepStrictEqual(r.itens[0], { codigo: '7891', nome: 'CANETA AZUL BIC', qtd: 10, un: 'UN', vlUnit: 1.5, vlTotal: 15 });
        assert.strictEqual(r.itens[1].qtd, 2); assert.strictEqual(r.itens[1].vlUnit, 26.9); assert.strictEqual(r.itens[1].un, 'RS');
        assert.strictEqual(r.emitente.cnpj, '12345678000199');
        assert.match(r.emitente.nome, /PAPELARIA CENTRAL/);
        assert.strictEqual(r.total, 68.8); assert.strictEqual(r.numero, '1234'); assert.strictEqual(r.serie, '1');
        assert.strictEqual(r.chave, CHAVE);
        assert.strictEqual(r.emissao, '2026-12-10T14:35:10-03:00');
    });
    test('também lê o texto copiado da página (sem HTML) e sem o "(Código: …)"', () => {
        const texto = `PAPELARIA CENTRAL LTDA\nCNPJ: 12.345.678/0001-99\nCANETA AZUL BIC (Código: 7891) Qtde.: 10 UN: UN Vl. Unit.: 1,50 Vl. Total 15,00\nGRAMPEADOR Qtde.: 1 UN: UN Vl. Unit.: 22,00 Vl. Total 22,00\nValor total R$ 37,00`;
        const r = c.lerTexto(texto);
        assert.deepStrictEqual(r.itens.map((i) => i.nome), ['CANETA AZUL BIC', 'GRAMPEADOR']);
        assert.strictEqual(r.total, 37);
    });
    test('milhar e vírgula decimal: 1.234,50 é 1234,5', () => {
        const r = c.lerTexto('LOJA CNPJ: 12.345.678/0001-99\nCADEIRA (Código: 1) Qtde.: 1 UN: UN Vl. Unit.: 1.234,50 Vl. Total 1.234,50');
        assert.strictEqual(r.itens[0].vlUnit, 1234.5);
    });
    test('página sem itens: diagnostica captcha, login, não encontrado e layout desconhecido', () => {
        assert.strictEqual(c.lerTexto('<html><body>Digite os caracteres da imagem <div class="g-recaptcha"></div></body></html>'), null);
        assert.strictEqual(c.diagnosticar('<div class="g-recaptcha"></div>').motivo, 'captcha');
        assert.strictEqual(c.diagnosticar('Faça login com sua conta gov.br').motivo, 'login');
        assert.strictEqual(c.diagnosticar('NFC-e não encontrada').motivo, 'nao_encontrado');
        assert.strictEqual(c.diagnosticar('<html>qualquer coisa</html>').motivo, 'layout');
    });
    test('só links .gov.br são abertos pelo servidor', () => {
        assert.ok(c.urlPermitida('http://nfce.sefaz.pe.gov.br/nfce-web/consultarNFCe?p=1'));
        for (const ruim of ['http://evil.com/x', 'http://127.0.0.1/', 'http://localhost/', 'https://sefaz.gov.br.evil.com/', 'http://user:pw@nfce.sefaz.pe.gov.br/', 'http://nfce.sefaz.pe.gov.br:8080/', 'file:///etc/passwd', 'ftp://x.gov.br/'])
            assert.strictEqual(c.urlPermitida(ruim), null, ruim);
    });
});

describe('buscarCupom', () => {
    const resp = (status, corpo, headers = {}) => ({ status, ok: status >= 200 && status < 300, headers: { get: (k) => headers[k.toLowerCase()] || null }, arrayBuffer: async () => Buffer.from(corpo) });
    const LINK = `http://nfce.sefaz.pe.gov.br/nfce-web/consultarNFCe?p=${CHAVE}|2|1|1|ABCDEF`;

    test('link do QR Code: o servidor abre a página e monta a conferência (modelo 65)', async () => {
        const visitados = [];
        const r = await c.buscarCupom(LINK, { fetchImpl: async (u) => { visitados.push(u); return resp(200, PAGINA); } });
        assert.ok(r.ok); assert.strictEqual(r.origem, 'sefaz'); assert.strictEqual(visitados.length, 1);
        assert.match(r.xml, /<mod>65<\/mod>/); assert.match(r.xml, new RegExp(`Id="NFe${CHAVE}"`)); assert.match(r.xml, /CANETA AZUL BIC/);
    });
    test('segue redirecionamento .gov.br, mas recusa redirecionar para fora', async () => {
        const ok = await c.buscarCupom(LINK, { fetchImpl: async (u) => (/nfce-web/.test(u) ? resp(302, '', { location: 'https://nfce.sefaz.pe.gov.br/final' }) : resp(200, PAGINA)) });
        assert.ok(ok.ok);
        const mau = await c.buscarCupom(LINK, { fetchImpl: async () => resp(302, '', { location: 'http://169.254.169.254/latest' }) });
        assert.strictEqual(mau.ok, false); assert.strictEqual(mau.motivo, 'rede');
    });
    test('captcha na página vira instrução de colar o texto; falha de rede e HTTP 500 também', async () => {
        const cap = await c.buscarCupom(LINK, { fetchImpl: async () => resp(200, '<div class="g-recaptcha"></div>') });
        assert.strictEqual(cap.motivo, 'captcha'); assert.match(cap.mensagem, /cole/i); assert.ok(cap.link);
        assert.strictEqual((await c.buscarCupom(LINK, { fetchImpl: async () => { throw new Error('ECONNRESET'); } })).motivo, 'rede');
        assert.strictEqual((await c.buscarCupom(LINK, { fetchImpl: async () => resp(500, 'x') })).motivo, 'rede');
    });
    test('texto colado funciona sem acessar a internet; só a chave orienta o que fazer', async () => {
        const sem = async () => { throw new Error('não devia chamar a rede'); };
        assert.ok((await c.buscarCupom(PAGINA, { fetchImpl: sem })).ok);
        const k = await c.buscarCupom(CHAVE, { fetchImpl: sem });
        assert.strictEqual(k.motivo, 'so_chave'); assert.match(k.link, /nfce\.sefaz\.pe\.gov\.br/);
        assert.strictEqual((await c.buscarCupom('', {})).motivo, 'vazio');
        assert.strictEqual((await c.buscarCupom('http://evil.com/x', { fetchImpl: sem })).motivo, 'url');
    });
    test('texto colado sem chave não inventa chave juntando números soltos', async () => {
        const r = await c.buscarCupom('LOJA\nCNPJ: 12.345.678/0001-99\nCANETA (Código: 1) Qtde.: 10 UN: UN Vl. Unit.: 1,50 Vl. Total 15,00\nNúmero: 8801 Série: 1', {});
        assert.ok(r.ok); assert.doesNotMatch(r.xml, /Id="NFe\d/);
    });
    test('XML de conferência escapa texto do cupom (sem injetar tags)', () => {
        const xml = c.montarXmlParaConferencia({ emitente: { nome: 'A & <B>', cnpj: '12345678000199' }, chave: CHAVE, numero: '1', serie: '1', emissao: '', itens: [{ codigo: '1', nome: 'X <script>', qtd: 1, un: 'UN', vlUnit: 1, vlTotal: 1 }], total: 1, desconto: 0 });
        assert.ok(!xml.includes('<script>')); assert.match(xml, /A &amp; &lt;B&gt;/);
    });
});
