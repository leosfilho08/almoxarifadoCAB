/**
 * Segurança básica do servidor (sem dependências externas).
 *
 *  - Bloqueio por excesso de tentativas de login (força bruta).
 *  - Cabeçalhos de proteção HTTP (o essencial do "helmet").
 *  - Política de senha e detecção de senhas padrão/fracas.
 *  - Avisos de configuração insegura na inicialização.
 */

/* ── 1. Tentativas de login ─────────────────────────────────────────────── */
const JANELA_MS = 15 * 60 * 1000;          // 15 minutos
const MAX_TENTATIVAS = 5;                  // por usuário + endereço
const BLOQUEIO_MS = 15 * 60 * 1000;
const tentativas = new Map();              // chave → { falhas: [timestamps], bloqueadoAte }

const chaveLogin = (username, ip) => `${String(username || '').toLowerCase()}|${ip}`;

/** Devolve quantos segundos faltam para liberar (0 = liberado). */
const segundosBloqueado = (username, ip) => {
    const reg = tentativas.get(chaveLogin(username, ip));
    if (!reg?.bloqueadoAte) return 0;
    const resta = reg.bloqueadoAte - Date.now();
    if (resta <= 0) { tentativas.delete(chaveLogin(username, ip)); return 0; }
    return Math.ceil(resta / 1000);
};

const registrarFalha = (username, ip) => {
    const k = chaveLogin(username, ip);
    const agora = Date.now();
    const reg = tentativas.get(k) || { falhas: [] };
    reg.falhas = reg.falhas.filter((t) => agora - t < JANELA_MS);
    reg.falhas.push(agora);
    if (reg.falhas.length >= MAX_TENTATIVAS) reg.bloqueadoAte = agora + BLOQUEIO_MS;
    tentativas.set(k, reg);
    if (tentativas.size > 5000) for (const [kk, v] of tentativas) if (!v.bloqueadoAte && !v.falhas.some((t) => agora - t < JANELA_MS)) tentativas.delete(kk);
    return { restantes: Math.max(0, MAX_TENTATIVAS - reg.falhas.length), bloqueado: !!reg.bloqueadoAte };
};

const limparFalhas = (username, ip) => tentativas.delete(chaveLogin(username, ip));

/* ── 2. Cabeçalhos HTTP ─────────────────────────────────────────────────── */
const securityHeaders = (req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');               // impede o sistema de ser embutido em outro site
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
    res.removeHeader('X-Powered-By');
    next();
};

/* ── 3. Senhas ──────────────────────────────────────────────────────────── */
const SENHAS_FRACAS = new Set(['admin', '123', '1234', '12345', '123456', '12345678', 'mudar123', 'senha', 'password',
    'teste', 'teste123', 'operador', 'cab', 'cab123', 'qwerty', 'abc123', '000000', '111111']);

/** Regras: 8+ caracteres, letras e números, diferente do usuário e fora da lista de senhas óbvias. */
const validarSenha = (senha, username = '') => {
    const s = String(senha || '');
    if (s.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.';
    if (!/[a-zA-Z]/.test(s) || !/\d/.test(s)) return 'Use letras e números na senha.';
    if (SENHAS_FRACAS.has(s.toLowerCase())) return 'Essa senha é muito comum. Escolha outra.';
    if (username && s.toLowerCase().includes(String(username).toLowerCase())) return 'A senha não pode conter o nome de usuário.';
    return null;
};

const ehSenhaFraca = (senha, username) => validarSenha(senha, username) !== null;

/* ── 4. Avisos de configuração ──────────────────────────────────────────── */
const avisosDeConfiguracao = () => {
    const avisos = [];
    const segredo = process.env.JWT_SECRET || '';
    if (require('../config/ensureSecret').fraco(segredo)) {
        avisos.push('JWT_SECRET fraco ou padrão no backend/.env — gere outro (64 caracteres aleatórios).');
    }
    if (String(process.env.NODE_ENV) !== 'production') avisos.push('NODE_ENV não está como "production".');
    return avisos;
};

module.exports = {
    segundosBloqueado, registrarFalha, limparFalhas, securityHeaders,
    validarSenha, ehSenhaFraca, avisosDeConfiguracao, MAX_TENTATIVAS, SENHAS_FRACAS,
};
