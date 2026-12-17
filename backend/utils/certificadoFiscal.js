/**
 * Certificado digital A1 (.pfx) da escola, usado só para falar com a Receita (Distribuição DF-e).
 *  - o arquivo fica na pasta de dados do programa (fiscal/), com permissão restrita;
 *  - a senha é guardada CIFRADA (AES-256-GCM) com uma chave derivada do segredo do servidor (JWT_SECRET);
 *  - nada disso entra no backup do sistema nem é devolvido por nenhuma rota.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const forge = require('node-forge');

const pasta = () => path.join(require('../config/dataDir').caminhos.raiz, 'fiscal');
const arqPfx = () => path.join(pasta(), 'certificado.pfx');
const arqSenha = () => path.join(pasta(), 'senha.enc');

const chaveSegredo = () => crypto.scryptSync(String(process.env.JWT_SECRET || 'gap-sem-segredo'), 'gap-fiscal-v1', 32);
const cifrar = (txt) => {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', chaveSegredo(), iv);
    const dados = Buffer.concat([c.update(String(txt), 'utf8'), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), dados]).toString('base64');
};
const decifrar = (b64) => {
    const b = Buffer.from(b64, 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', chaveSegredo(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
};

const erro = (m) => Object.assign(new Error(m), { status: 400 });

/** Abre o .pfx: devolve certificado, chave privada (PEM) e dados de identificação. */
const ler = (pfx, senha) => {
    let p12;
    try { p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(forge.util.createBuffer(pfx.toString('binary'))), String(senha || '')); }
    catch { throw erro('Não consegui abrir o certificado. Confira o arquivo (.pfx) e a senha.'); }
    const certs = (p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] || []).map((b) => b.cert).filter(Boolean);
    const keyBag = (p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] || [])[0]
        || (p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] || [])[0];
    if (!certs.length || !keyBag?.key) throw erro('O arquivo não contém certificado e chave privada.');
    // o certificado da empresa é o que casa com a chave privada
    const pubN = keyBag.key.n?.toString(16);
    const cert = certs.find((c) => c.publicKey.n?.toString(16) === pubN) || certs[0];
    const cn = cert.subject.getField('CN')?.value || '';
    // e-CNPJ ICP-Brasil: "RAZAO SOCIAL:12345678000199"
    const cnpj = (/:(\d{14})\b/.exec(cn) || /(\d{14})/.exec(cn) || [])[1] || '';
    return {
        certPem: forge.pki.certificateToPem(cert),
        keyPem: forge.pki.privateKeyToPem(keyBag.key),
        cadeiaPem: certs.filter((c) => c !== cert).map((c) => forge.pki.certificateToPem(c)),
        cnpj, nome: cn.replace(/:\d{14}$/, '').trim(),
        validade: cert.validity.notAfter, inicio: cert.validity.notBefore,
    };
};

/** Valida e guarda. Devolve só dados públicos (nunca a senha nem a chave). */
const instalar = (pfx, senha) => {
    const d = ler(pfx, senha);
    if (d.validade < new Date()) throw erro(`Este certificado venceu em ${d.validade.toLocaleDateString('pt-BR')}.`);
    if (d.inicio > new Date()) throw erro('Este certificado ainda não está válido.');
    if (!d.cnpj) throw erro('Não encontrei o CNPJ neste certificado. É preciso um certificado e-CNPJ (A1) da escola; certificado de pessoa física (e-CPF) não serve.');
    fs.mkdirSync(pasta(), { recursive: true, mode: 0o700 });
    fs.writeFileSync(arqPfx(), pfx, { mode: 0o600 });
    fs.writeFileSync(arqSenha(), cifrar(senha), { mode: 0o600 });
    return { cnpj: d.cnpj, nome: d.nome, validade: d.validade };
};

const instalado = () => fs.existsSync(arqPfx()) && fs.existsSync(arqSenha());

/** Certificado pronto para usar (PEM + pfx + senha) ou null. */
const carregar = () => {
    if (!instalado()) return null;
    try {
        const pfx = fs.readFileSync(arqPfx());
        const senha = decifrar(fs.readFileSync(arqSenha(), 'utf8'));
        return { pfx, senha, ...ler(pfx, senha) };
    } catch { return null; }
};

const remover = () => { for (const a of [arqPfx(), arqSenha()]) { try { fs.unlinkSync(a); } catch { /* já não existe */ } } };

module.exports = { instalar, carregar, instalado, remover, ler, cifrar, decifrar };
