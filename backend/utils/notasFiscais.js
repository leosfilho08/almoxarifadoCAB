/**
 * Caixa de notas fiscais da escola: traz da Receita as NF-e emitidas contra o CNPJ do colégio,
 * registra a ciência da operação (para liberar o XML completo) e guarda tudo para dar entrada no estoque.
 * Respeita os limites da Receita: sem notas novas, espera 1 hora; no máximo 18 consultas por chave/hora.
 */
const NotaFiscal = require('../models/NotaFiscal');
const FiscalConfig = require('../models/FiscalConfig');
const certificadoFiscal = require('./certificadoFiscal');
const sefaz = require('./sefaz');
const { isValidKey } = require('./fiscalKey');
const log = require('./logger');

const ESPERA_MIN = 61;
const LIMITE_CHAVE_POR_HORA = 18;
const consultasPorChave = [];                 // horários das consultas por chave (memória do servidor)
let emAndamento = null;

const obterConfig = async () => (await FiscalConfig.findOne({ chave: 'fiscal' })) || (await FiscalConfig.create({ chave: 'fiscal' }));
const maisMinutos = (n) => new Date(Date.now() + n * 60000);
const erro = (m, status = 400) => Object.assign(new Error(m), { status });

const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
const data = (v) => { const d = v ? new Date(v) : null; return d && !isNaN(d.getTime()) ? d : undefined; };

/** Grava um documento recebido da Receita (resumo, nota completa ou evento de cancelamento). */
const processarDoc = async ({ schema, xml, nsu }, origem = 'automatica') => {
    const tipo = String(schema).split('_')[0];
    const obj = sefaz.parser.parse(xml);
    if (tipo === 'procNFe') {
        const nfe = sefaz.achar(obj, 'NFe'); const inf = nfe?.infNFe;
        const chave = String(inf?.['@_Id'] || '').replace(/\D/g, '') || sefaz.txt(sefaz.achar(obj, 'chNFe'));
        if (!/^\d{44}$/.test(chave)) return null;
        const ide = inf.ide || {}; const emit = inf.emit || {};
        const campos = {
            situacao: 'completa', xml, nsu, baixadaEm: new Date(),
            emitenteCnpj: String(emit.CNPJ || ''), emitenteNome: String(emit.xNome || ''),
            numero: String(ide.nNF || ''), serie: String(ide.serie ?? ''), emitidaEm: data(ide.dhEmi || ide.dEmi),
            valor: num(inf.total?.ICMSTot?.vNF),
        };
        return NotaFiscal.findOneAndUpdate({ chave }, { $set: campos, $setOnInsert: { origem, status: 'Nova' } }, { upsert: true, returnDocument: 'after' });
    }
    if (tipo === 'resNFe') {
        const r = obj.resNFe || sefaz.achar(obj, 'resNFe') || {};
        const chave = String(r.chNFe || '');
        if (!/^\d{44}$/.test(chave)) return null;
        const existente = await NotaFiscal.findOne({ chave }).select('situacao');
        const base = { emitenteCnpj: String(r.CNPJ || r.CPF || ''), emitenteNome: String(r.xNome || ''), emitidaEm: data(r.dhEmi), valor: num(r.vNF), nsu };
        if (existente) { if (existente.situacao === 'resumo') await NotaFiscal.updateOne({ chave }, { $set: base }); }
        else await NotaFiscal.create({ chave, ...base, situacao: 'resumo', origem, numero: chave.slice(25, 34).replace(/^0+/, ''), serie: chave.slice(22, 25).replace(/^0+/, '') || '0' });
        if (String(r.cSitNFe) === '3') await NotaFiscal.updateOne({ chave }, { $set: { status: 'Cancelada' } });
        return NotaFiscal.findOne({ chave });
    }
    if (tipo === 'resEvento' || tipo === 'procEventoNFe') {
        const ev = sefaz.achar(obj, 'infEvento') || sefaz.achar(obj, 'resEvento') || {};
        const chave = String(ev.chNFe || ''); const tp = String(ev.tpEvento || '');
        if (tp === '110111' && /^\d{44}$/.test(chave)) await NotaFiscal.updateOne({ chave }, { $set: { status: 'Cancelada' } });
    }
    return null;
};

/** Ciência da Operação para uma nota (libera o XML completo). */
const darCiencia = async (chave, { cfg, cert, transport }) => {
    const r = await sefaz.registrarCiencia({ cfg, cert, chave }, transport);
    if (r.ok) await NotaFiscal.updateOne({ chave }, { $set: { cienciaEm: new Date() } });
    return r;
};

const permitirConsultaPorChave = () => {
    const h = Date.now() - 3600000;
    while (consultasPorChave.length && consultasPorChave[0] < h) consultasPorChave.shift();
    if (consultasPorChave.length >= LIMITE_CHAVE_POR_HORA) throw erro('Limite de consultas da Receita por hora atingido. Tente de novo daqui a pouco; as notas também chegam sozinhas.', 429);
    consultasPorChave.push(Date.now());
};

/** Consulta uma nota pela chave; se só veio o resumo, registra a ciência e consulta de novo. */
const buscarPorChave = async (chaveBruta, { transport, ciencia = true } = {}) => {
    const chave = String(chaveBruta || '').replace(/\D/g, '');
    if (!isValidKey(chave)) throw erro('Chave de acesso inválida: confira os 44 números.');
    const existente = await NotaFiscal.findOne({ chave });
    if (existente?.situacao === 'completa') return existente;
    const cert = certificadoFiscal.carregar();
    if (!cert) throw erro('Instale o certificado digital da escola em Configurações para buscar notas na Receita.');
    const cfg = await obterConfig();
    if (chave.slice(6, 20) === cert.cnpj) throw erro('Esta chave é de uma nota emitida pela própria escola. Só notas de compra (emitidas por fornecedores) podem ser baixadas.');
    const consultar = async () => { permitirConsultaPorChave(); return sefaz.consultarDist({ cfg, cert, modo: 'chave', valor: chave }, transport); };
    let r = await consultar();
    if (r.cStat === '656') throw erro('A Receita pediu para aguardar (consumo indevido). Tente novamente em cerca de 1 hora.', 429);
    if (r.cStat !== '138') throw erro(`A Receita respondeu: ${r.cStat} — ${r.xMotivo || 'nota não localizada'}. Só aparecem notas emitidas contra o CNPJ da escola.`, 404);
    for (const d of r.docs) await processarDoc(d, 'chave');
    let nota = await NotaFiscal.findOne({ chave });
    if (nota && nota.situacao === 'resumo' && ciencia) {
        const c = await darCiencia(chave, { cfg, cert, transport });
        if (!c.ok) throw erro(`Não consegui registrar a ciência da operação: ${c.cStat} — ${c.xMotivo}`, 502);
        r = await consultar();
        for (const d of r.docs) await processarDoc(d, 'chave');
        nota = await NotaFiscal.findOne({ chave });
    }
    if (!nota) throw erro('A Receita não devolveu esta nota.', 404);
    return nota;
};

/** Registra ciência das notas que ainda são só resumo e tenta baixar o XML completo (até `limite` por rodada). */
const completarResumos = async ({ cfg, cert, transport, limite = 12 }) => {
    const pendentes = await NotaFiscal.find({ situacao: 'resumo', status: { $ne: 'Cancelada' }, cienciaEm: { $exists: false } }).sort({ emitidaEm: -1 }).limit(limite).lean();
    let liberadas = 0;
    for (const n of pendentes) {
        try {
            const c = await darCiencia(n.chave, { cfg, cert, transport });
            if (!c.ok) { log.warn(`[fiscal] ciência recusada para ${n.chave}: ${c.cStat} ${c.xMotivo}`); continue; }
            permitirConsultaPorChave();
            const r = await sefaz.consultarDist({ cfg, cert, modo: 'chave', valor: n.chave }, transport);
            if (r.cStat === '656') break;
            for (const d of r.docs) await processarDoc(d);
            liberadas++;
        } catch (e) { log.warn(`[fiscal] não foi possível completar ${n.chave}: ${e.message}`); if (/limite/i.test(e.message)) break; }
    }
    return liberadas;
};

/** Rodada de sincronização (automática ou pelo botão). */
const sincronizar = async ({ forcar = false, transport } = {}) => {
    if (emAndamento) return emAndamento;
    emAndamento = (async () => {
        const cert = certificadoFiscal.carregar();
        if (!cert) return { ok: false, motivo: 'sem-certificado' };
        const cfg = await obterConfig();
        if (!cfg.ativo && !forcar) return { ok: false, motivo: 'desligado' };
        if (cfg.proximaConsultaEm && cfg.proximaConsultaEm > new Date()) return { ok: false, motivo: 'aguardando', proximaConsultaEm: cfg.proximaConsultaEm };
        let novos = 0;
        try {
            for (let volta = 0; volta < 30; volta++) {
                const r = await sefaz.consultarDist({ cfg, cert, modo: 'ultNSU', valor: cfg.ultNSU }, transport);
                cfg.ultimaConsultaEm = new Date();
                if (r.cStat === '656') { cfg.proximaConsultaEm = maisMinutos(ESPERA_MIN); cfg.ultimoErro = 'A Receita pediu para aguardar (consumo indevido). Nova tentativa automática em 1 hora.'; break; }
                if (r.cStat === '137') { if (r.ultNSU) cfg.ultNSU = r.ultNSU; cfg.proximaConsultaEm = maisMinutos(ESPERA_MIN); cfg.ultimoErro = ''; break; }
                if (r.cStat !== '138') { cfg.ultimoErro = `Receita: ${r.cStat} — ${r.xMotivo}`; cfg.proximaConsultaEm = maisMinutos(30); break; }
                for (const d of r.docs) { if (await processarDoc(d)) novos++; }
                cfg.ultNSU = r.ultNSU || cfg.ultNSU; cfg.maxNSU = r.maxNSU || cfg.maxNSU; cfg.ultimoErro = '';
                if (!r.ultNSU || r.ultNSU === r.maxNSU) { cfg.proximaConsultaEm = maisMinutos(ESPERA_MIN); break; }
            }
        } catch (e) {
            cfg.ultimoErro = e.message; cfg.proximaConsultaEm = maisMinutos(15);
            log.warn(`[fiscal] sincronização falhou: ${e.message}`);
        }
        await cfg.save();
        let liberadas = 0;
        if (cfg.cienciaAutomatica && !cfg.ultimoErro) {
            try { liberadas = await completarResumos({ cfg, cert, transport }); } catch (e) { log.warn(`[fiscal] ${e.message}`); }
        }
        if (novos || liberadas) log.info(`[fiscal] ${novos} documento(s) novo(s) da Receita; ${liberadas} nota(s) com XML liberado.`);
        return { ok: !cfg.ultimoErro, novos, liberadas, erro: cfg.ultimoErro, proximaConsultaEm: cfg.proximaConsultaEm };
    })().finally(() => { emAndamento = null; });
    return emAndamento;
};

/** De tempos em tempos: a própria rotina respeita a espera da Receita, então é seguro chamar com frequência. */
const iniciarSincronizacaoFiscal = () => {
    const rodar = () => sincronizar().catch((e) => log.warn(`[fiscal] ${e.message}`));
    setTimeout(rodar, 120 * 1000).unref();
    setInterval(rodar, 10 * 60 * 1000).unref();
};

/** Depois que a entrada é salva, a nota sai da fila de "novas". */
const marcarLancada = async (chave, entryId) => { if (/^\d{44}$/.test(String(chave || ''))) await NotaFiscal.updateOne({ chave }, { $set: { status: 'Lançada', entryId } }); };

module.exports = { obterConfig, processarDoc, buscarPorChave, sincronizar, completarResumos, iniciarSincronizacaoFiscal, marcarLancada, darCiencia };
