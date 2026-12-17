/**
 * Conversa com a Receita (Ambiente Nacional da NF-e):
 *  - Distribuição DF-e: lista/baixa as notas emitidas contra o CNPJ da escola (por NSU ou por chave);
 *  - Manifestação do destinatário: "Ciência da Operação" (210210), que libera o XML completo.
 * Autenticação por certificado digital A1 (TLS com certificado de cliente). O transporte é injetável
 * para os testes não dependerem da internet.
 */
const https = require('https');
const zlib = require('zlib');
const { XMLParser } = require('fast-xml-parser');
const { SignedXml } = require('xml-crypto');

const URLS = {
    producao: { dist: 'https://www1.nfe.fazenda.gov.br/NFeDistribuicaoDFe/NFeDistribuicaoDFe.asmx', evento: 'https://www.nfe.fazenda.gov.br/NFeRecepcaoEvento4/NFeRecepcaoEvento4.asmx' },
    homologacao: { dist: 'https://hom1.nfe.fazenda.gov.br/NFeDistribuicaoDFe/NFeDistribuicaoDFe.asmx', evento: 'https://hom1.nfe.fazenda.gov.br/NFeRecepcaoEvento4/NFeRecepcaoEvento4.asmx' },
};
const NS_DIST = 'http://www.portalfiscal.inf.br/nfe/wsdl/NFeDistribuicaoDFe';
const NS_EVENTO = 'http://www.portalfiscal.inf.br/nfe/wsdl/NFeRecepcaoEvento4';

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_', removeNSPrefix: true, textNodeName: '#text', parseTagValue: false, parseAttributeValue: false });

/** Procura um elemento pelo nome em qualquer nível. */
const achar = (obj, nome) => {
    if (!obj || typeof obj !== 'object') return undefined;
    if (nome in obj) return obj[nome];
    for (const v of Object.values(obj)) { const r = achar(v, nome); if (r !== undefined) return r; }
    return undefined;
};
const lista = (v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);
const txt = (v) => (v && typeof v === 'object' ? String(v['#text'] ?? '') : String(v ?? ''));

const soap = (corpo) => `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body>${corpo}</soap12:Body></soap12:Envelope>`;

const montarDist = ({ ambiente, cUF, cnpj, modo, valor }) => {
    const consulta = modo === 'chave' ? `<consChNFe><chNFe>${valor}</chNFe></consChNFe>`
        : modo === 'nsu' ? `<consNSU><NSU>${String(valor).padStart(15, '0')}</NSU></consNSU>`
            : `<distNSU><ultNSU>${String(valor || 0).padStart(15, '0')}</ultNSU></distNSU>`;
    const dados = `<distDFeInt xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.01"><tpAmb>${ambiente === 'homologacao' ? 2 : 1}</tpAmb><cUFAutor>${cUF}</cUFAutor><CNPJ>${cnpj}</CNPJ>${consulta}</distDFeInt>`;
    return soap(`<nfeDistDFeInteresse xmlns="${NS_DIST}"><nfeDadosMsg>${dados}</nfeDadosMsg></nfeDistDFeInteresse>`);
};

/** Transporte padrão: HTTPS com o certificado A1 como credencial. */
const transporteHttps = (url, corpo, { pfx, senha, acao, tlsSemVerificar }) => new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = https.request({
        method: 'POST', hostname: u.hostname, path: u.pathname, port: u.port || 443, pfx, passphrase: senha, timeout: 60000,
        rejectUnauthorized: !tlsSemVerificar,
        headers: { 'Content-Type': `application/soap+xml; charset=utf-8; action="${acao}"`, 'Content-Length': Buffer.byteLength(corpo) },
    }, (res) => {
        const partes = []; res.on('data', (d) => partes.push(d));
        res.on('end', () => {
            const texto = Buffer.concat(partes).toString('utf8');
            if (res.statusCode >= 400) return reject(Object.assign(new Error(`A Receita respondeu HTTP ${res.statusCode}.`), { http: res.statusCode }));
            resolve(texto);
        });
    });
    req.on('timeout', () => req.destroy(Object.assign(new Error('A Receita demorou demais para responder.'), { codigo: 'TIMEOUT' })));
    req.on('error', (e) => reject(traduzirErroDeRede(e)));
    req.end(corpo);
});

const traduzirErroDeRede = (e) => {
    const c = e.code || e.codigo || '';
    if (/UNABLE_TO_VERIFY|SELF_SIGNED|CERT_|ERR_TLS_CERT/.test(c)) return Object.assign(new Error('Não consegui confirmar a identidade do servidor da Receita (cadeia de certificados). Em Configurações, ligue "Não conferir o certificado do servidor da Receita" e tente de novo.'), { codigo: 'TLS_CADEIA' });
    if (/ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|TIMEOUT/.test(c)) return Object.assign(new Error('Sem conexão com a Receita agora. Tente novamente mais tarde.'), { codigo: 'REDE' });
    return e;
};

/** Distribuição DF-e. modo: 'ultNSU' (lote a partir do último NSU), 'chave' (uma nota) ou 'nsu'. */
const consultarDist = async ({ cfg, cert, modo, valor }, transport = transporteHttps) => {
    const url = URLS[cfg.ambiente === 'homologacao' ? 'homologacao' : 'producao'].dist;
    const corpo = montarDist({ ambiente: cfg.ambiente, cUF: cfg.cUF, cnpj: cert.cnpj, modo, valor });
    const resposta = await transport(url, corpo, { pfx: cert.pfx, senha: cert.senha, acao: `${NS_DIST}/nfeDistDFeInteresse`, tlsSemVerificar: !!cfg.tlsSemVerificar });
    const ret = achar(parser.parse(resposta), 'retDistDFeInt');
    if (!ret) throw new Error('Resposta inesperada da Receita (não veio o retorno da distribuição).');
    const docs = lista(achar(ret, 'docZip')).map((d) => {
        const schema = String(d['@_schema'] || '');
        let xml = '';
        try { xml = zlib.gunzipSync(Buffer.from(txt(d), 'base64')).toString('utf8'); } catch { /* documento corrompido: ignora */ }
        return { nsu: String(d['@_NSU'] || ''), schema, xml };
    }).filter((d) => d.xml);
    return { cStat: txt(ret.cStat), xMotivo: txt(ret.xMotivo), ultNSU: txt(ret.ultNSU), maxNSU: txt(ret.maxNSU), docs };
};

const horaBrasilia = () => `${new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 19)}-03:00`;

/** XML do evento de Ciência da Operação, já assinado com o certificado da escola. */
const montarCiencia = ({ ambiente, cnpj, chave, cert }) => {
    const id = `ID210210${chave}01`;
    const evento = `<envEvento xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00"><idLote>${Date.now().toString().slice(-15)}</idLote><evento versao="1.00"><infEvento Id="${id}"><cOrgao>91</cOrgao><tpAmb>${ambiente === 'homologacao' ? 2 : 1}</tpAmb><CNPJ>${cnpj}</CNPJ><chNFe>${chave}</chNFe><dhEvento>${horaBrasilia()}</dhEvento><tpEvento>210210</tpEvento><nSeqEvento>1</nSeqEvento><verEvento>1.00</verEvento><detEvento versao="1.00"><descEvento>Ciencia da Operacao</descEvento></detEvento></infEvento></evento></envEvento>`;
    const sig = new SignedXml({
        privateKey: cert.keyPem, publicCert: cert.certPem,
        signatureAlgorithm: 'http://www.w3.org/2000/09/xmldsig#rsa-sha1',
        canonicalizationAlgorithm: 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315',
    });
    sig.addReference({
        xpath: "//*[local-name(.)='infEvento']",
        transforms: ['http://www.w3.org/2000/09/xmldsig#enveloped-signature', 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315'],
        digestAlgorithm: 'http://www.w3.org/2000/09/xmldsig#sha1',
    });
    sig.computeSignature(evento, { location: { reference: "//*[local-name(.)='evento']/*[local-name(.)='infEvento']", action: 'after' } });
    return sig.getSignedXml();
};

/** Registra a Ciência da Operação. ok = registrada agora ou já registrada antes. */
const registrarCiencia = async ({ cfg, cert, chave }, transport = transporteHttps) => {
    const url = URLS[cfg.ambiente === 'homologacao' ? 'homologacao' : 'producao'].evento;
    const xml = montarCiencia({ ambiente: cfg.ambiente, cnpj: cert.cnpj, chave, cert });
    const corpo = soap(`<nfeDadosMsg xmlns="${NS_EVENTO}">${xml.replace(/^<\?xml[^>]*\?>/, '')}</nfeDadosMsg>`);
    const resposta = await transport(url, corpo, { pfx: cert.pfx, senha: cert.senha, acao: `${NS_EVENTO}/nfeRecepcaoEvento`, tlsSemVerificar: !!cfg.tlsSemVerificar });
    const obj = parser.parse(resposta);
    const lote = achar(obj, 'retEnvEvento');
    const inf = achar(lista(achar(obj, 'retEvento'))[0] || {}, 'infEvento') || {};
    const cStat = txt(inf.cStat) || txt(lote?.cStat);
    const xMotivo = txt(inf.xMotivo) || txt(lote?.xMotivo);
    // 135/136: registrado; 573: já havia ciência desta nota
    return { ok: ['135', '136', '573'].includes(cStat), cStat, xMotivo };
};

module.exports = { URLS, montarDist, montarCiencia, consultarDist, registrarCiencia, transporteHttps, achar, lista, txt, parser };
