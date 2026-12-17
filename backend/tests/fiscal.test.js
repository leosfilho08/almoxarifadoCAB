const { test, describe, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'); const os = require('os'); const path = require('path'); const zlib = require('zlib');
process.env.GAP_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'gap-fiscal-'));
process.env.JWT_SECRET = 'segredo-de-teste-1234567890';
require('../config/mongoosePlugins');
const forge = require('node-forge');
const { SignedXml } = require('xml-crypto');
const certFiscal = require('../utils/certificadoFiscal');
const sefaz = require('../utils/sefaz');

/** Gera um .pfx de teste parecido com um e-CNPJ: CN "ESCOLA TESTE:12345678000199". */
const criarPfx = (senha, { dias = 365, cn = 'COLEGIO TESTE:12345678000199' } = {}) => {
    const keys = forge.pki.rsa.generateKeyPair(2048);
    const cert = forge.pki.createCertificate();
    cert.publicKey = keys.publicKey; cert.serialNumber = '01';
    cert.validity.notBefore = new Date(Date.now() - 86400000); cert.validity.notAfter = new Date(Date.now() + dias * 86400000);
    const attrs = [{ name: 'commonName', value: cn }, { name: 'countryName', value: 'BR' }];
    cert.setSubject(attrs); cert.setIssuer(attrs); cert.sign(keys.privateKey, forge.md.sha256.create());
    const p12 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], senha, { algorithm: '3des' });
    return Buffer.from(forge.asn1.toDer(p12).getBytes(), 'binary');
};

describe('Certificado digital da escola', () => {
    test('instala, lê o CNPJ e guarda a senha cifrada (nunca em texto)', () => {
        const pfx = criarPfx('minhasenha');
        const info = certFiscal.instalar(pfx, 'minhasenha');
        assert.strictEqual(info.cnpj, '12345678000199');
        assert.match(info.nome, /COLEGIO TESTE/);
        const dir = path.join(process.env.GAP_DATA_DIR, 'fiscal');
        assert.ok(!fs.readFileSync(path.join(dir, 'senha.enc'), 'utf8').includes('minhasenha'));
        const c = certFiscal.carregar();
        assert.strictEqual(c.senha, 'minhasenha');
        assert.strictEqual(c.cnpj, '12345678000199');
        certFiscal.remover(); assert.strictEqual(certFiscal.carregar(), null);
    });
    test('senha errada, vencido e sem CNPJ são recusados com mensagem clara', () => {
        assert.throws(() => certFiscal.instalar(criarPfx('certa'), 'errada'), /senha/i);
        assert.throws(() => certFiscal.instalar(criarPfx('x', { dias: -2 }), 'x'), /venceu|válido/);
        assert.throws(() => certFiscal.instalar(criarPfx('x', { cn: 'JOAO DA SILVA' }), 'x'), /CNPJ/);
        assert.throws(() => certFiscal.instalar(Buffer.from('lixo'), 'x'), /abrir/);
    });
});

describe('Pedidos à Receita', () => {
    test('consulta por chave e por NSU montam o XML esperado', () => {
        const porChave = sefaz.montarDist({ ambiente: 'producao', cUF: 26, cnpj: '12345678000199', modo: 'chave', valor: '1'.repeat(44) });
        assert.match(porChave, /<tpAmb>1<\/tpAmb><cUFAutor>26<\/cUFAutor><CNPJ>12345678000199<\/CNPJ><consChNFe><chNFe>1{44}<\/chNFe>/);
        assert.match(porChave, /soap-envelope/);
        const porNsu = sefaz.montarDist({ ambiente: 'homologacao', cUF: 26, cnpj: '12345678000199', modo: 'ultNSU', valor: '12' });
        assert.match(porNsu, /<tpAmb>2<\/tpAmb>.*<distNSU><ultNSU>000000000000012<\/ultNSU>/);
    });

    test('o evento de ciência sai assinado e a assinatura confere com o certificado', () => {
        certFiscal.instalar(criarPfx('s'), 's'); const cert = certFiscal.carregar();
        const chave = '2'.repeat(44);
        const xml = sefaz.montarCiencia({ ambiente: 'producao', cnpj: cert.cnpj, chave, cert });
        assert.match(xml, new RegExp(`<infEvento Id="ID210210${chave}01">`));
        assert.match(xml, /<tpEvento>210210<\/tpEvento>/);
        assert.match(xml, /<\/infEvento><Signature/);
        assert.match(xml, /<X509Certificate>/);
        const v = new SignedXml({ publicCert: cert.certPem });
        const doc = new (require('@xmldom/xmldom').DOMParser)().parseFromString(xml);
        const sig = doc.getElementsByTagName('Signature')[0];
        v.loadSignature(sig);
        assert.ok(v.checkSignature(xml), 'assinatura inválida: ' + (v.getSignatureValidationErrors?.() || []).join('; '));
        certFiscal.remover();
    });
});

/** Respostas simuladas da Receita. */
const docZip = (nsu, schema, xml) => `<docZip NSU="${nsu}" schema="${schema}">${zlib.gzipSync(Buffer.from(xml)).toString('base64')}</docZip>`;
const retorno = (cStat, xMotivo, ultNSU, maxNSU, docs = '') => `<?xml version="1.0"?><soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope"><soap:Body><nfeDistDFeInteresseResponse xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeDistribuicaoDFe"><nfeDistDFeInteresseResult><retDistDFeInt xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.01"><tpAmb>1</tpAmb><cStat>${cStat}</cStat><xMotivo>${xMotivo}</xMotivo><ultNSU>${ultNSU}</ultNSU><maxNSU>${maxNSU}</maxNSU>${docs ? `<loteDistDFeInt>${docs}</loteDistDFeInt>` : ''}</retDistDFeInt></nfeDistDFeInteresseResult></nfeDistDFeInteresseResponse></soap:Body></soap:Envelope>`;

describe('Leitura das respostas', () => {
    test('descompacta os documentos do lote', async () => {
        const cert = { cnpj: '12345678000199', pfx: Buffer.alloc(1), senha: 'x' };
        const transport = async () => retorno('138', 'Documento localizado', '000000000000002', '000000000000002', docZip('000000000000001', 'resNFe_v1.01.xsd', '<resNFe><chNFe>1</chNFe></resNFe>') + docZip('000000000000002', 'procNFe_v4.00.xsd', '<nfeProc/>'));
        const r = await sefaz.consultarDist({ cfg: { ambiente: 'producao', cUF: 26 }, cert, modo: 'ultNSU', valor: '0' }, transport);
        assert.strictEqual(r.cStat, '138');
        assert.deepStrictEqual(r.docs.map((d) => d.schema), ['resNFe_v1.01.xsd', 'procNFe_v4.00.xsd']);
        assert.strictEqual(r.docs[0].xml, '<resNFe><chNFe>1</chNFe></resNFe>');
    });
    test('nenhum documento (137) e consumo indevido (656) vêm sem lote', async () => {
        const cert = { cnpj: '12345678000199', pfx: Buffer.alloc(1), senha: 'x' };
        for (const [c, m] of [['137', 'Nenhum documento localizado'], ['656', 'Consumo Indevido']]) {
            const r = await sefaz.consultarDist({ cfg: { ambiente: 'producao', cUF: 26 }, cert, modo: 'ultNSU', valor: '0' }, async () => retorno(c, m, '000000000000000', '000000000000000'));
            assert.strictEqual(r.cStat, c); assert.deepStrictEqual(r.docs, []);
        }
    });
    test('resposta do evento: 135 e 573 contam como registrada', async () => {
        certFiscal.instalar(criarPfx('s'), 's'); const cert = certFiscal.carregar();
        for (const [st, ok] of [['135', true], ['573', true], ['494', false]]) {
            const transport = async () => `<soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope"><soap:Body><retEnvEvento xmlns="http://www.portalfiscal.inf.br/nfe"><cStat>128</cStat><retEvento><infEvento><cStat>${st}</cStat><xMotivo>x</xMotivo></infEvento></retEvento></retEnvEvento></soap:Body></soap:Envelope>`;
            assert.strictEqual((await sefaz.registrarCiencia({ cfg: { ambiente: 'producao' }, cert, chave: '3'.repeat(44) }, transport)).ok, ok);
        }
        certFiscal.remover();
    });
});
