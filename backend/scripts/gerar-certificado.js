/**
 * Gera o certificado HTTPS do GAP para a rede da escola e liga o HTTPS no gap.env.
 * Uso: node scripts/gerar-certificado.js [ip-ou-nome-extra ...]
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { caminhos } = require('../config/dataDir');
const { listLanAddresses } = require('../utils/network');
const cert = require('../utils/certificados');
const os = require('os');

// o endereço do PUBLIC_URL entra sempre: no Docker é o único jeito de saber o IP do servidor
let publico = '';
try { publico = new URL(process.env.PUBLIC_URL).hostname; } catch { /* sem PUBLIC_URL */ }
const extras = [publico, ...process.argv.slice(2)].filter(Boolean);
const ehIp = (v) => /^\d{1,3}(\.\d{1,3}){3}$/.test(v);
const ips = [...new Set([...extras.filter(ehIp), ...listLanAddresses().map((a) => a.address)])];
const nomes = [...new Set([os.hostname(), ...extras.filter((v) => !ehIp(v))])];

console.log('\nGerando certificado HTTPS (pode levar alguns segundos)...');
const r = cert.gerarTudo({ ips, nomes });
const PORTA_HTTPS = Number(process.env.HTTPS_PORT) || 3443;
cert.definirNoEnv(caminhos.config, { HTTPS_CERT: r.arquivos.cert, HTTPS_KEY: r.arquivos.chave, HTTPS_PORT: String(PORTA_HTTPS) });

const porta = Number(process.env.PORT) || 4000;
console.log(`\n✔ Certificado do servidor criado para: ${[...ips, ...nomes].join(', ') || 'localhost'}`);
console.log(r.reaproveitouAutoridade
    ? '✔ A autoridade já existente foi reaproveitada: os aparelhos que já instalaram continuam funcionando.'
    : '✔ Autoridade local criada. Cada celular/computador precisa instalá-la UMA vez (passo 2 abaixo).');
console.log(`✔ HTTPS ligado em ${caminhos.config} (porta ${PORTA_HTTPS}).`);
console.log('\nPróximos passos:');
console.log('  1. Reinicie o sistema (feche e abra o INICIAR).');
console.log(`  2. Em cada celular, abra  http://${ips[0] || 'IP-DO-SERVIDOR'}:${porta}/instalar-certificado  e siga os passos.`);
console.log(`  3. Use sempre  https://${ips[0] || 'IP-DO-SERVIDOR'}:${PORTA_HTTPS}  (os QR Codes novos já saem com esse endereço).`);
console.log(`\nSe o firewall bloquear, libere a porta ${PORTA_HTTPS} (o DIAGNOSTICO-REDE ajuda).\n`);
