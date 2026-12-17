/**
 * HTTPS na rede da escola, sem programas externos.
 *
 * Cria uma AUTORIDADE LOCAL do colégio (instalada uma vez em cada celular/computador) e, a partir
 * dela, o certificado do servidor com os endereços da rede. Se o IP do servidor mudar, só o
 * certificado do servidor é refeito: quem já instalou a autoridade continua confiando.
 * Com o certificado confiável, a câmera ao vivo e a instalação como aplicativo passam a funcionar.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const forge = require('node-forge');
const { DATA_DIR } = require('../config/dataDir');

const PASTA = path.join(DATA_DIR, 'certificados');
const ARQ = {
    ca: path.join(PASTA, 'cab-ca.crt'), caChave: path.join(PASTA, 'cab-ca.key'),
    cert: path.join(PASTA, 'servidor.pem'), chave: path.join(PASTA, 'servidor.key'),
};
const { pki } = forge;
const serial = () => '00' + crypto.randomBytes(8).toString('hex');
const nome = (cn) => [{ name: 'commonName', value: cn }, { name: 'organizationName', value: 'Colegio Americano Batista' }];

/** Autoridade local: vale 10 anos. */
const criarAutoridade = () => {
    const keys = pki.rsa.generateKeyPair(2048);
    const cert = pki.createCertificate();
    cert.publicKey = keys.publicKey; cert.serialNumber = serial();
    cert.validity.notBefore = new Date(Date.now() - 86400000);
    cert.validity.notAfter = new Date(Date.now() + 3650 * 86400000);
    cert.setSubject(nome('GAP CAB - Autoridade local')); cert.setIssuer(nome('GAP CAB - Autoridade local'));
    cert.setExtensions([
        { name: 'basicConstraints', cA: true, critical: true },
        { name: 'keyUsage', keyCertSign: true, cRLSign: true, digitalSignature: true, critical: true },
        { name: 'subjectKeyIdentifier' },
    ]);
    cert.sign(keys.privateKey, forge.md.sha256.create());
    return { certPem: pki.certificateToPem(cert), keyPem: pki.privateKeyToPem(keys.privateKey) };
};

/**
 * Certificado do servidor assinado pela autoridade. Vale 800 dias: o iPhone recusa certificados
 * de servidor com mais de 825 dias.
 */
const criarCertificadoServidor = (ca, { ips = [], nomes = [] } = {}) => {
    const caCert = pki.certificateFromPem(ca.certPem);
    const caKey = pki.privateKeyFromPem(ca.keyPem);
    const keys = pki.rsa.generateKeyPair(2048);
    const cert = pki.createCertificate();
    cert.publicKey = keys.publicKey; cert.serialNumber = serial();
    cert.validity.notBefore = new Date(Date.now() - 86400000);
    cert.validity.notAfter = new Date(Date.now() + 800 * 86400000);
    cert.setSubject(nome('GAP CAB')); cert.setIssuer(caCert.subject.attributes);
    const alt = [
        ...[...new Set(['localhost', ...nomes])].filter(Boolean).map((value) => ({ type: 2, value })),
        ...[...new Set(['127.0.0.1', ...ips])].filter(Boolean).map((ip) => ({ type: 7, ip })),
    ];
    cert.setExtensions([
        { name: 'basicConstraints', cA: false, critical: true },
        { name: 'keyUsage', digitalSignature: true, keyEncipherment: true, critical: true },
        { name: 'extKeyUsage', serverAuth: true },
        { name: 'subjectAltName', altNames: alt },
        { name: 'authorityKeyIdentifier', keyIdentifier: caCert.generateSubjectKeyIdentifier().getBytes() },
    ]);
    cert.sign(caKey, forge.md.sha256.create());
    return { certPem: pki.certificateToPem(cert), keyPem: pki.privateKeyToPem(keys.privateKey), enderecos: alt.length };
};

/** Grava (ou troca) chaves num arquivo .env sem mexer nas outras linhas. */
const definirNoEnv = (arquivo, valores) => {
    const linhas = fs.existsSync(arquivo) ? fs.readFileSync(arquivo, 'utf8').split(/\r?\n/) : [];
    const chaves = new Set(Object.keys(valores));
    const mantidas = linhas.filter((l) => !chaves.has(l.split('=')[0].trim()));
    while (mantidas.length && mantidas[mantidas.length - 1] === '') mantidas.pop();
    const novas = Object.entries(valores).map(([k, v]) => `${k}=${v}`);
    fs.mkdirSync(path.dirname(arquivo), { recursive: true });
    fs.writeFileSync(arquivo, [...mantidas, ...novas, ''].join('\n'));
};

/** Gera tudo na pasta de dados: reaproveita a autoridade se já existir. */
const gerarTudo = ({ ips, nomes } = {}) => {
    fs.mkdirSync(PASTA, { recursive: true });
    let reaproveitou = false;
    let ca;
    if (fs.existsSync(ARQ.ca) && fs.existsSync(ARQ.caChave)) { ca = { certPem: fs.readFileSync(ARQ.ca, 'utf8'), keyPem: fs.readFileSync(ARQ.caChave, 'utf8') }; reaproveitou = true; }
    else { ca = criarAutoridade(); fs.writeFileSync(ARQ.ca, ca.certPem); fs.writeFileSync(ARQ.caChave, ca.keyPem, { mode: 0o600 }); }
    const srv = criarCertificadoServidor(ca, { ips, nomes });
    fs.writeFileSync(ARQ.cert, srv.certPem); fs.writeFileSync(ARQ.chave, srv.keyPem, { mode: 0o600 });
    return { reaproveitouAutoridade: reaproveitou, arquivos: ARQ, enderecos: srv.enderecos };
};

/**
 * Estes dois atendentes rodam também no servidor HTTP simples que só redireciona para o HTTPS,
 * onde NÃO existem os atalhos do Express (res.send, res.type...). Por isso usam só o que é nativo.
 */
const responder = (res, status, tipo, corpo, extras = {}) => {
    res.statusCode = status;
    res.setHeader('Content-Type', tipo);
    for (const [k, v] of Object.entries(extras)) res.setHeader(k, v);
    res.end(corpo);
};

/** Entrega a autoridade (só o certificado público) para instalar nos aparelhos. */
const baixarAutoridade = (req, res) => {
    if (!fs.existsSync(ARQ.ca)) return responder(res, 404, 'text/plain; charset=utf-8', 'HTTPS ainda não foi configurado neste servidor (rode GERAR-CERTIFICADO).');
    responder(res, 200, 'application/x-x509-ca-cert', fs.readFileSync(ARQ.ca), { 'Content-Disposition': 'attachment; filename="GAP-CAB-autoridade.crt"' });
};

/** Página simples, aberta no celular, com o passo a passo de cada sistema. */
const paginaInstalacao = (req, res) => {
    const pronto = fs.existsSync(ARQ.ca);
    responder(res, 200, 'text/html; charset=utf-8', `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GAP — instalar certificado</title><style>body{font-family:system-ui,sans-serif;max-width:640px;margin:0 auto;padding:20px;line-height:1.5;color:#1f2937}
h1{color:#9a3412}a.btn{display:inline-block;background:#c2410c;color:#fff;padding:14px 20px;border-radius:12px;text-decoration:none;font-weight:700;margin:8px 0}
h2{margin-top:28px;font-size:1.1rem}li{margin:6px 0}code{background:#f3f4f6;padding:1px 6px;border-radius:6px}</style></head><body>
<h1>GAP — Colégio Americano Batista</h1>
<p>Para a <b>câmera</b> e a instalação como aplicativo funcionarem, este aparelho precisa confiar no certificado do sistema. É feito <b>uma única vez</b>.</p>
${pronto ? '<a class="btn" href="/cab-ca.crt">1. Baixar o certificado</a>' : '<p><b>O HTTPS ainda não foi configurado no servidor.</b> Peça ao TI para rodar o GERAR-CERTIFICADO.</p>'}
<h2>Android</h2><ol><li>Toque em <b>Baixar o certificado</b>.</li><li>Abra <b>Configurações › Segurança › Mais configurações › Criptografia e credenciais › Instalar um certificado › Certificado de CA</b>.</li><li>Escolha o arquivo baixado e confirme o aviso.</li></ol>
<h2>iPhone / iPad</h2><ol><li>Toque em <b>Baixar o certificado</b> e em <b>Permitir</b>.</li><li><b>Ajustes › Perfil baixado › Instalar</b>.</li><li><b>Ajustes › Geral › Sobre › Ajustes de Confiança do Certificado</b> e ative <b>GAP CAB - Autoridade local</b>.</li></ol>
<h2>Windows</h2><ol><li>Baixe o arquivo, clique duas vezes e <b>Instalar certificado</b>.</li><li>Escolha <b>Computador local</b> e <b>Colocar todos os certificados no repositório a seguir › Autoridades de Certificação Raiz Confiáveis</b>.</li></ol>
<p>Depois, abra o sistema pelo endereço que começa com <code>https://</code> que o TI informou.</p></body></html>`);
};

module.exports = { PASTA, ARQ, criarAutoridade, criarCertificadoServidor, definirNoEnv, gerarTudo, baixarAutoridade, paginaInstalacao };
