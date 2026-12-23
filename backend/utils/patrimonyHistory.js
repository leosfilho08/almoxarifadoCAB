/**
 * Histórico do bem: calcula o que mudou entre duas "fotografias" do cadastro e grava os eventos.
 * Nunca interrompe a operação principal: falha ao gravar histórico só vai para o log.
 */
const PatrimonyEvent = require('../models/PatrimonyEvent');
const Patrimony = require('../models/Patrimony');
const log = require('./logger');

const nome = (v) => (v && typeof v === 'object' ? v.name || '' : '') ;
const idDe = (v) => String(v?._id || v?.id || v || '');

/** Fotografia do bem com nomes legíveis (setor, local, responsável). */
const fotografar = async (id) => {
    if (!id) return null;
    return Patrimony.findById(id).populate('sector', 'name').populate('location', 'name').populate('responsible', 'name').lean();
};

const ROTULOS = { name: 'nome', quantity: 'quantidade', classification: 'categoria', invoiceNumber: 'nota fiscal', description: 'descrição' };
const vazio = (t) => t || 'não informado';

/**
 * Diferença entre antes e depois → lista de eventos { type, description, changes }.
 * antes = null significa bem novo (evento de cadastro).
 */
const eventosDeMudanca = (antes, depois) => {
    if (!depois) return [];
    if (!antes) {
        const onde = [nome(depois.sector), nome(depois.location)].filter(Boolean).join(' / ');
        return [{ type: 'cadastro', description: `Bem cadastrado${onde ? ` em ${onde}` : ''}` }];
    }
    const eventos = [];
    const mudouSetor = idDe(antes.sector) !== idDe(depois.sector);
    const mudouLocal = idDe(antes.location) !== idDe(depois.location);
    if (mudouSetor || mudouLocal) {
        const partes = [];
        const changes = {};
        if (mudouSetor) { partes.push(`Setor: ${vazio(nome(antes.sector))} → ${vazio(nome(depois.sector))}`); changes.setor = { de: nome(antes.sector), para: nome(depois.sector) }; }
        if (mudouLocal) { partes.push(`Sala/local: ${vazio(nome(antes.location))} → ${vazio(nome(depois.location))}`); changes.local = { de: nome(antes.location), para: nome(depois.location) }; }
        eventos.push({ type: 'localizacao', description: `Mudou de lugar — ${partes.join(' · ')}`, changes });
    }
    if (idDe(antes.responsible) !== idDe(depois.responsible)) {
        eventos.push({ type: 'responsavel', description: `Responsável: ${vazio(nome(antes.responsible))} → ${vazio(nome(depois.responsible))}`, changes: { responsavel: { de: nome(antes.responsible), para: nome(depois.responsible) } } });
    }
    if (antes.status !== depois.status) {
        const baixa = depois.status === 'Baixado';
        eventos.push({ type: baixa ? 'baixa' : 'situacao', description: baixa ? `Baixado${depois.notes ? ` — ${String(depois.notes).slice(0, 200)}` : ''}` : `Situação: ${antes.status} → ${depois.status}`, changes: { situacao: { de: antes.status, para: depois.status } } });
    }
    const dia = (d) => (d ? new Date(d).toISOString().slice(0, 10).split('-').reverse().join('/') : '');
    const outros = {};
    if (dia(antes.warrantyUntil) !== dia(depois.warrantyUntil)) outros.garantia = { de: dia(antes.warrantyUntil), para: dia(depois.warrantyUntil) };
    for (const campo of Object.keys(ROTULOS)) {
        const a = antes[campo] ?? ''; const d = depois[campo] ?? '';
        if (String(a) !== String(d)) outros[ROTULOS[campo]] = { de: a, para: d };
    }
    if (Object.keys(outros).length) eventos.push({ type: 'edicao', description: `Alterou ${Object.keys(outros).join(', ')}`, changes: outros });
    return eventos;
};

/** Grava um evento (aceita req ou um usuário). Sem await obrigatório: falha não derruba nada. */
const registrarEvento = async (quem, patrimonyId, { type, description, changes, refModel = '', refId = '', tagNumber = '' }) => {
    try {
        const u = quem?.user || quem || {};
        await PatrimonyEvent.create({
            patrimonyId, tagNumber, type, description: String(description).slice(0, 500), changes,
            byId: u.id || u._id || undefined, byName: u.name || u.username || '',
            refModel, refId: refId ? String(refId) : '',
        });
    } catch (e) { log.warn(`Histórico do bem não registrado (${type}): ${e.message}`); }
};

/** Compara as duas fotografias e grava o que mudou. */
const registrarMudancas = async (quem, antes, depois) => {
    const tag = depois?.tagNumber || antes?.tagNumber || '';
    for (const ev of eventosDeMudanca(antes, depois)) await registrarEvento(quem, depois._id, { ...ev, tagNumber: tag });
};

module.exports = { fotografar, eventosDeMudanca, registrarEvento, registrarMudancas };
