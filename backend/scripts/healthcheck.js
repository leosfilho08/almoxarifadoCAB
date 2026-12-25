// Usado pelo Docker: o servidor está respondendo? (com HTTPS, pergunta na porta segura)
const path = require('path');
const fs = require('fs');
const dados = process.env.GAP_DATA_DIR || path.join(require('os').homedir(), 'GAP-dados');
let arquivo = {};
try { arquivo = require('dotenv').parse(fs.readFileSync(path.join(dados, 'gap.env'))); } catch { /* sem gap.env */ }
const cfg = (k) => (k in process.env ? process.env[k] : arquivo[k]);

const seguro = !!(cfg('HTTPS_CERT') && cfg('HTTPS_KEY') && fs.existsSync(cfg('HTTPS_CERT')));
const porta = seguro ? Number(cfg('HTTPS_PORT')) || 443 : Number(cfg('PORT')) || 4000;
const req = require(seguro ? 'https' : 'http').get(
    { host: '127.0.0.1', port: porta, path: '/api/health', rejectUnauthorized: false, timeout: 4000 },
    (res) => process.exit(res.statusCode === 200 ? 0 : 1),
);
req.on('error', () => process.exit(1));
req.on('timeout', () => process.exit(1));
