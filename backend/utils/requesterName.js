/**
 * Validação do nome de quem solicita — o pedido pelo QR não tem login, então o nome
 * é a única identificação. Nomes genéricos inviabilizam auditoria e são recusados.
 */
const GENERICOS = ['teste', 'test', 'usuario', 'usuário', 'user', 'setor', 'almoxarifado', 'solicitante', 'funcionario',
    'funcionário', 'professor', 'professora', 'secretaria', 'coordenacao', 'coordenação', 'direcao', 'direção', 'admin',
    'eu', 'nome', 'xxx', 'aaa', 'asd', 'qwe', 'ninguem', 'ninguém'];

const validarNomeSolicitante = (bruto) => {
    const nome = String(bruto || '').replace(/\s+/g, ' ').trim();
    if (nome.length < 5) return { ok: false, message: 'Escreva o seu nome completo (nome e sobrenome).' };
    const partes = nome.split(' ').filter((p) => p.length > 1);
    if (partes.length < 2) return { ok: false, message: 'Informe nome e sobrenome — é assim que o pedido é identificado na auditoria.' };
    const semAcento = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (GENERICOS.includes(semAcento) || partes.every((p) => GENERICOS.includes(p.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()))) {
        return { ok: false, message: 'Use o seu nome real (nome e sobrenome), não um nome genérico.' };
    }
    if (/^(.)\1+$/.test(semAcento.replace(/ /g, ''))) return { ok: false, message: 'Nome inválido. Escreva o seu nome completo.' };
    // Padroniza: "maria da SILVA" -> "Maria da Silva"
    const minusculas = ['de', 'da', 'do', 'das', 'dos', 'e'];
    const formatado = nome.toLowerCase().split(' ')
        .map((p, i) => (i > 0 && minusculas.includes(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
        .join(' ');
    return { ok: true, nome: formatado };
};

module.exports = { validarNomeSolicitante, GENERICOS };
