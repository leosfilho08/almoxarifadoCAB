const { test, describe, before } = require('node:test');
const assert = require('node:assert');
const https = require('https');
const os = require('os');
const fs = require('fs');
const path = require('path');
const { X509Certificate } = require('node:crypto');

process.env.GAP_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'gap-cert-'));
const c = require('../utils/certificados');

describe('Certificado HTTPS da rede local', () => {
    let ca; let srv;
    before(() => { ca = c.criarAutoridade(); srv = c.criarCertificadoServidor(ca, { ips: ['192.168.1.43'], nomes: ['almoxarifado'] }); });

    test('o certificado do servidor vale para os IPs e nomes informados', () => {
        const x = new X509Certificate(srv.certPem);
        assert.ok(x.checkIP('192.168.1.43'));
        assert.ok(x.checkIP('127.0.0.1'));
        assert.ok(x.checkHost('localhost'));
        assert.ok(x.checkHost('almoxarifado'));
        assert.ok(!x.checkIP('10.9.9.9'));
    });
    test('é assinado pela autoridade e a autoridade é CA', () => {
        const x = new X509Certificate(srv.certPem); const a = new X509Certificate(ca.certPem);
        assert.ok(x.checkIssued(a));
        assert.ok(x.verify(a.publicKey));
        assert.ok(a.ca);
        assert.ok(!x.ca);
    });
    test('validade do servidor respeita o limite do iPhone (825 dias)', () => {
        const x = new X509Certificate(srv.certPem);
        const dias = (new Date(x.validTo) - new Date(x.validFrom)) / 86400000;
        assert.ok(dias <= 825, `validade de ${dias} dias`);
    });
    test('um navegador que confia na autoridade abre o servidor por https', async () => {
        const servidor = https.createServer({ cert: srv.certPem, key: srv.keyPem }, (req, res) => res.end('ok')).listen(0, '127.0.0.1');
        await new Promise((r) => servidor.on('listening', r));
        const { port } = servidor.address();
        const corpo = await new Promise((resolve, reject) => https.get({ host: '127.0.0.1', port, ca: ca.certPem, servername: 'localhost' }, (res) => { let d = ''; res.on('data', (x) => d += x); res.on('end', () => resolve(d)); }).on('error', reject));
        assert.strictEqual(corpo, 'ok');
        // sem confiar na autoridade, é recusado
        await assert.rejects(new Promise((resolve, reject) => https.get({ host: '127.0.0.1', port, servername: 'localhost' }, resolve).on('error', reject)));
        servidor.close();
    });
    test('gerarTudo grava os arquivos e reaproveita a autoridade na segunda vez', () => {
        const a = c.gerarTudo({ ips: ['10.0.0.5'] });
        assert.strictEqual(a.reaproveitouAutoridade, false);
        const antes = fs.readFileSync(c.ARQ.ca, 'utf8');
        const b = c.gerarTudo({ ips: ['10.0.0.9'] });
        assert.strictEqual(b.reaproveitouAutoridade, true);
        assert.strictEqual(fs.readFileSync(c.ARQ.ca, 'utf8'), antes, 'a autoridade não muda quando o IP muda');
        assert.ok(new X509Certificate(fs.readFileSync(c.ARQ.cert)).checkIP('10.0.0.9'));
    });
    test('definirNoEnv troca só as chaves pedidas', () => {
        const f = path.join(process.env.GAP_DATA_DIR, 'gap.env');
        fs.writeFileSync(f, 'PORT=4000\nHTTPS_PORT=443\nJWT_SECRET=abc\n');
        c.definirNoEnv(f, { HTTPS_PORT: '3443', HTTPS_CERT: '/x/c.pem' });
        assert.strictEqual(fs.readFileSync(f, 'utf8'), 'PORT=4000\nJWT_SECRET=abc\nHTTPS_PORT=3443\nHTTPS_CERT=/x/c.pem\n');
    });
});

describe('Páginas de instalação no servidor HTTP simples (sem Express)', () => {
    const http = require('http');
    const get = (port, url) => new Promise((resolve, reject) => http.get({ host: '127.0.0.1', port, path: url }, (res) => {
        const partes = []; res.on('data', (d) => partes.push(d)); res.on('end', () => resolve({ status: res.statusCode, tipo: res.headers['content-type'], corpo: Buffer.concat(partes) }));
    }).on('error', reject));

    test('a página e o certificado abrem sem derrubar o servidor', async () => {
        c.gerarTudo({ ips: ['10.0.0.5'] });
        // mesmo formato do servidor de redirecionamento do index.js: http puro, sem res.send/res.type
        const srv = http.createServer((req, res) => {
            if (req.url === '/instalar-certificado') return c.paginaInstalacao(req, res);
            if (req.url === '/cab-ca.crt') return c.baixarAutoridade(req, res);
            res.statusCode = 404; res.end();
        }).listen(0, '127.0.0.1');
        await new Promise((r) => srv.on('listening', r));
        const { port } = srv.address();
        const pagina = await get(port, '/instalar-certificado');
        assert.strictEqual(pagina.status, 200);
        assert.match(pagina.tipo, /text\/html/);
        assert.match(pagina.corpo.toString(), /Baixar o certificado/);
        const ca = await get(port, '/cab-ca.crt');
        assert.strictEqual(ca.status, 200);
        assert.strictEqual(ca.tipo, 'application/x-x509-ca-cert');
        assert.ok(new X509Certificate(ca.corpo).ca);
        srv.close();
    });
});
