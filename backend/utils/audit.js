/**
 * Registro de auditoria. Nunca interrompe a operação principal: se o registro
 * falhar, o erro é apenas anotado no log do servidor.
 */
const AuditLog = require('../models/AuditLog');
const log = require('./logger');

/** Campos que valem a pena comparar (o resto é ruído: datas internas, versões...). */
const IGNORAR = new Set(['_id', 'id', '__v', 'createdAt', 'updatedAt', 'password', 'items', 'returns', 'receipt']);

/** Diferença entre o antes e o depois: { preco: { de: 10, para: 12 } } */
const diferencas = (antes = {}, depois = {}) => {
    const mudou = {};
    for (const campo of new Set([...Object.keys(antes || {}), ...Object.keys(depois || {})])) {
        if (IGNORAR.has(campo)) continue;
        const a = antes?.[campo]; const d = depois?.[campo];
        const norm = (v) => (v && typeof v === 'object' && v._id ? String(v._id) : v && typeof v === 'object' ? JSON.stringify(v) : v);
        if (norm(a) !== norm(d) && !(a == null && d === '') && !(d == null && a === '')) mudou[campo] = { de: a ?? null, para: d ?? null };
    }
    return Object.keys(mudou).length ? mudou : undefined;
};

const registrarAuditoria = (req, { acao, entidade, entidadeId, descricao, alteracoes, usuario }) => {
    const quem = usuario || req?.user || {};
    AuditLog.create({
        acao, entidade,
        entidadeId: entidadeId ? String(entidadeId) : undefined,
        descricao: String(descricao || '').slice(0, 500),
        alteracoes,
        usuarioId: quem._id || quem.id || undefined,
        usuarioNome: quem.name || quem.username || '',
        ip: req?.ip || '',
    }).catch((e) => log.warn(`Auditoria não registrada (${acao} ${entidade}): ${e.message}`));
};

module.exports = { registrarAuditoria, diferencas };
