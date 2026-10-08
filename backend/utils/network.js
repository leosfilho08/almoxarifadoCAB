/**
 * Descobre o endereço pelo qual os OUTROS equipamentos da rede acessam o sistema.
 * Usado nos QR Codes das etiquetas (que não podem apontar para "localhost").
 */
const os = require('os');

const isPrivate = (ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
// Adaptadores virtuais que normalmente NÃO são a rede da escola
const VIRTUAL = /(docker|veth|br-|vbox|virtualbox|vmnet|vmware|hyper-v|vethernet|wsl|tailscale|zerotier|loopback|tun|tap)/i;

/** Lista os IPv4 da máquina, do mais provável ao menos provável. */
const listLanAddresses = () => {
    const list = [];
    for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
        for (const a of addrs || []) {
            if (a.family !== 'IPv4' && a.family !== 4) continue;
            if (a.internal || a.address.startsWith('169.254.')) continue;
            let score = 0;
            if (isPrivate(a.address)) score += 10;
            if (a.address.startsWith('192.168.')) score += 3;
            if (VIRTUAL.test(name)) score -= 20;
            list.push({ interface: name, address: a.address, score });
        }
    }
    return list.sort((x, y) => y.score - x.score);
};

/**
 * Endereço público do sistema:
 *  1. PUBLIC_URL do .env (ex.: http://192.168.1.43:4000), se definido;
 *  2. senão, o IP da rede local detectado + PORT.
 */
const getPublicUrl = () => {
    const configured = (process.env.PUBLIC_URL || '').trim().replace(/\/+$/, '');
    if (configured) return { url: configured, source: 'env' };
    // Com HTTPS ligado, os QR Codes passam a usar https:// e a porta segura
    const seguro = !!(process.env.HTTPS_CERT && process.env.HTTPS_KEY);
    const port = seguro ? Number(process.env.HTTPS_PORT) || 443 : Number(process.env.PORT) || 4000;
    const padrao = seguro ? 443 : 80;
    const best = listLanAddresses()[0];
    if (best) return { url: `${seguro ? 'https' : 'http'}://${best.address}${port === padrao ? '' : `:${port}`}`, source: 'auto' };
    return { url: '', source: 'none' };
};

module.exports = { listLanAddresses, getPublicUrl };
