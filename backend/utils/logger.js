/**
 * Log do servidor com data/hora e nível, gravado também em arquivo
 * (backend/logs/gap-AAAA-MM-DD.log), mantendo os últimos 30 dias.
 * Substitui os console.log soltos: quando algo dá errado, há registro do que aconteceu.
 */
const fs = require('fs');
const path = require('path');

const PASTA = process.env.LOG_DIR || path.join(__dirname, '..', 'logs');
const NIVEL = (process.env.LOG_LEVEL || 'info').toLowerCase();
const ORDEM = { debug: 10, info: 20, warn: 30, error: 40 };
let pastaPronta = false;

const garantirPasta = () => {
    if (pastaPronta) return true;
    try { fs.mkdirSync(PASTA, { recursive: true }); pastaPronta = true; } catch { /* sem permissão: segue só no console */ }
    return pastaPronta;
};

const limparAntigos = () => {
    if (!garantirPasta()) return;
    const limite = Date.now() - 30 * 24 * 3600 * 1000;
    for (const f of fs.readdirSync(PASTA)) {
        if (!/^gap-\d{4}-\d{2}-\d{2}\.log$/.test(f)) continue;
        const caminho = path.join(PASTA, f);
        try { if (fs.statSync(caminho).mtimeMs < limite) fs.unlinkSync(caminho); } catch { /* ignora */ }
    }
};

const escrever = (nivel, msg) => {
    if (ORDEM[nivel] < (ORDEM[NIVEL] || 20)) return;
    const agora = new Date();
    const linha = `${agora.toISOString()} [${nivel.toUpperCase()}] ${msg}`;
    (nivel === 'error' ? console.error : nivel === 'warn' ? console.warn : console.log)(linha);
    if (garantirPasta()) {
        const arquivo = path.join(PASTA, `gap-${agora.toISOString().slice(0, 10)}.log`);
        fs.appendFile(arquivo, linha + '\n', () => {});
    }
};

limparAntigos();
setInterval(limparAntigos, 24 * 3600 * 1000).unref();

module.exports = {
    debug: (m) => escrever('debug', m),
    info: (m) => escrever('info', m),
    warn: (m) => escrever('warn', m),
    error: (m) => escrever('error', m),
    PASTA,
};
