/**
 * Caixa de notas fiscais com a Receita simulada (banco real).
 * Só roda com um MongoDB de teste: GAP_TEST_MONGO=mongodb://127.0.0.1:27018 npm test
 */
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'); const os = require('os'); const path = require('path'); const zlib = require('zlib');
process.env.GAP_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'gap-nf-'));
process.env.JWT_SECRET = 'segredo-de-teste-1234567890';
const mongoose = require('mongoose');
const forge = require('node-forge');

const URI = process.env.GAP_TEST_MONGO;
const d = URI ? describe : describe.skip;

const criarPfx = (senha, cn) => {
    const keys = forge.pki.rsa.generateKeyPair(2048); const cert = forge.pki.createCertificate();
    cert.publicKey = keys.publicKey; cert.serialNumber = '01';
    cert.validity.notBefore = new Date(Date.now() - 86400000); cert.validity.notAfter = new Date(Date.now() + 365 * 86400000);
    const attrs = [{ name: 'commonName', value: cn }]; cert.setSubject(attrs); cert.setIssuer(attrs); cert.sign(keys.privateKey, forge.md.sha256.create());
    return Buffer.from(forge.asn1.toDer(forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], senha, { algorithm: '3des' })).getBytes(), 'binary');
};
const { checkDigit } = require('../utils/fiscalKey');
const chaveValida = (cnpj, nNF) => { const c = `262612${cnpj}55001${String(nNF).padStart(9, '0')}1${String(nNF).padStart(8, '0')}`; return c + checkDigit(c); };
const docZip = (nsu, schema, xml) => `<docZip NSU="${nsu}" schema="${schema}">${zlib.gzipSync(Buffer.from(xml)).toString('base64')}</docZip>`;
const retorno = (cStat, ultNSU, maxNSU, docs = '') => `<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope"><s:Body><retDistDFeInt xmlns="http://www.portalfiscal.inf.br/nfe"><cStat>${cStat}</cStat><xMotivo>m${cStat}</xMotivo><ultNSU>${ultNSU}</ultNSU><maxNSU>${maxNSU}</maxNSU>${docs ? `<loteDistDFeInt>${docs}</loteDistDFeInt>` : ''}</retDistDFeInt></s:Body></s:Envelope>`;
const resNFe = (chave, nome = 'FORNECEDOR A') => `<resNFe xmlns="http://www.portalfiscal.inf.br/nfe"><chNFe>${chave}</chNFe><CNPJ>${chave.slice(6, 20)}</CNPJ><xNome>${nome}</xNome><dhEmi>2026-12-09T10:00:00-03:00</dhEmi><vNF>170.00</vNF><cSitNFe>1</cSitNFe></resNFe>`;
const procNFe = (chave) => `<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe Id="NFe${chave}" versao="4.00"><ide><mod>55</mod><serie>1</serie><nNF>${Number(chave.slice(25, 34))}</nNF><dhEmi>2026-12-09T10:00:00-03:00</dhEmi></ide><emit><CNPJ>${chave.slice(6, 20)}</CNPJ><xNome>FORNECEDOR A</xNome></emit><det nItem="1"><prod><cProd>1</cProd><xProd>SACO ALVEJADO</xProd><uCom>UN</uCom><qCom>2.0000</qCom><vUnCom>5.0000</vUnCom><vProd>10.00</vProd></prod></det><total><ICMSTot><vNF>10.00</vNF></ICMSTot></total></infNFe></NFe></nfeProc>`;
const eventoCancel = (chave) => `<resEvento xmlns="http://www.portalfiscal.inf.br/nfe"><chNFe>${chave}</chNFe><tpEvento>110111</tpEvento></resEvento>`;

d('Notas fiscais da Receita (banco real, Receita simulada)', () => {
    let NotaFiscal, FiscalConfig, notas, certFiscal;
    before(async () => {
        await mongoose.connect(`${URI}/gap_test_${Date.now()}`);
        NotaFiscal = require('../models/NotaFiscal'); FiscalConfig = require('../models/FiscalConfig');
        notas = require('../utils/notasFiscais'); certFiscal = require('../utils/certificadoFiscal');
        certFiscal.instalar(criarPfx('s', 'ESCOLA TESTE:99999999000191'), 's');
    });
    after(async () => { certFiscal.remover(); await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });

    test('sincronizar guarda resumo e nota completa, avança o NSU e espera 1 h quando acaba', async () => {
        const a = chaveValida('11111111000111', 10); const b = chaveValida('22222222000122', 20); const c = chaveValida('33333333000133', 30);
        let chamadas = 0;
        const transport = async () => {
            chamadas++;
            if (chamadas === 1) return retorno('138', '000000000000003', '000000000000003', docZip('000000000000001', 'resNFe_v1.01.xsd', resNFe(a)) + docZip('000000000000002', 'procNFe_v4.00.xsd', procNFe(b)) + docZip('000000000000003', 'resNFe_v1.01.xsd', resNFe(c)));
            return retorno('137', '000000000000003', '000000000000003');
        };
        const r = await notas.sincronizar({ transport, forcar: true });
        assert.strictEqual(r.novos, 3);
        const lista = await NotaFiscal.find().lean();
        assert.strictEqual(lista.length, 3);
        assert.strictEqual(lista.find((n) => n.chave === a).situacao, 'resumo');
        const nb = lista.find((n) => n.chave === b);
        assert.strictEqual(nb.situacao, 'completa'); assert.ok(nb.xml.includes('SACO ALVEJADO')); assert.strictEqual(nb.valor, 10); assert.strictEqual(nb.numero, '20');
        const cfg = await FiscalConfig.findOne({ chave: 'fiscal' });
        assert.strictEqual(cfg.ultNSU, '000000000000003');
        assert.ok(cfg.proximaConsultaEm > new Date(Date.now() + 50 * 60000), 'deve esperar cerca de 1 hora');
        // dentro da espera, não consulta a Receita de novo
        const antes = chamadas;
        assert.strictEqual((await notas.sincronizar({ transport })).motivo, 'aguardando');
        assert.strictEqual(chamadas, antes);
    });

    test('resumo nunca rebaixa uma nota completa; cancelamento marca a nota como Cancelada', async () => {
        const b = (await NotaFiscal.findOne({ situacao: 'completa' })).chave;
        await notas.processarDoc({ schema: 'resNFe_v1.01.xsd', xml: resNFe(b, 'OUTRO NOME'), nsu: '9' });
        const n = await NotaFiscal.findOne({ chave: b });
        assert.strictEqual(n.situacao, 'completa'); assert.strictEqual(n.emitenteNome, 'FORNECEDOR A');
        await notas.processarDoc({ schema: 'resEvento_v1.01.xsd', xml: eventoCancel(b), nsu: '10' });
        assert.strictEqual((await NotaFiscal.findOne({ chave: b })).status, 'Cancelada');
    });

    test('consumo indevido (656) bloqueia as consultas por 1 hora e guarda o aviso', async () => {
        await FiscalConfig.updateOne({ chave: 'fiscal' }, { $unset: { proximaConsultaEm: 1 } });
        const r = await notas.sincronizar({ transport: async () => retorno('656', '000000000000003', '000000000000003') , forcar: true });
        assert.ok(r.erro && /aguardar/.test(r.erro));
        assert.ok((await FiscalConfig.findOne({ chave: 'fiscal' })).proximaConsultaEm > new Date());
    });

    test('buscar por chave: recebe o resumo, dá ciência e consulta de novo até vir o XML completo', async () => {
        const chave = chaveValida('44444444000144', 40);
        const passos = [];
        const transport = async (url, corpo) => {
            if (/RecepcaoEvento/.test(url)) { passos.push('ciencia'); assert.match(corpo, /210210/); return `<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope"><s:Body><retEnvEvento xmlns="http://www.portalfiscal.inf.br/nfe"><cStat>128</cStat><retEvento><infEvento><cStat>135</cStat><xMotivo>ok</xMotivo></infEvento></retEvento></retEnvEvento></s:Body></s:Envelope>`; }
            passos.push('consulta');
            return passos.filter((p) => p === 'consulta').length === 1
                ? retorno('138', '1', '1', docZip('1', 'resNFe_v1.01.xsd', resNFe(chave)))
                : retorno('138', '2', '2', docZip('2', 'procNFe_v4.00.xsd', procNFe(chave)));
        };
        const n = await notas.buscarPorChave(chave, { transport });
        assert.deepStrictEqual(passos, ['consulta', 'ciencia', 'consulta']);
        assert.strictEqual(n.situacao, 'completa'); assert.ok(n.cienciaEm); assert.strictEqual(n.origem, 'chave');
    });

    test('buscar por chave recusa chave inválida, nota da própria escola e nota não localizada', async () => {
        await assert.rejects(notas.buscarPorChave('123'), /inválida/);
        await assert.rejects(notas.buscarPorChave(chaveValida('99999999000191', 5)), /própria escola/);
        await assert.rejects(notas.buscarPorChave(chaveValida('55555555000155', 50), { transport: async () => retorno('137', '0', '0') }), /137/);
    });

    test('marcarLancada tira a nota da fila de novas e guarda a entrada', async () => {
        const nova = await NotaFiscal.findOne({ situacao: 'completa', status: 'Nova' });
        const id = new mongoose.Types.ObjectId();
        await notas.marcarLancada(nova.chave, id);
        const n = await NotaFiscal.findById(nova._id);
        assert.strictEqual(n.status, 'Lançada'); assert.strictEqual(String(n.entryId), String(id));
    });
});
