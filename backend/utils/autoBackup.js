/**
 * Backup automático diário, executado pelo próprio servidor.
 *
 * Por que aqui e não só num agendador do Windows: se ninguém configurar o agendador,
 * o colégio fica sem backup sem saber. Rodando junto com o sistema, o backup acontece
 * enquanto o sistema estiver ligado — e a tela de Configurações mostra se deu certo.
 *
 * Cada backup é VERIFICADO logo depois de gravado: o arquivo é relido e as contagens
 * conferidas com o banco. Backup que nunca foi conferido não é backup.
 *
 * .env:  BACKUP_AUTO=true | BACKUP_HOUR=22 | BACKUP_DIR=... | BACKUP_KEEP_DAYS=30
 */
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { exportAll, parseBackupFiles, COLLECTIONS, toEJSONString } = require('./backupRestore');
const log = require('./logger');

const PASTA = process.env.BACKUP_DIR || path.join(__dirname, '..', 'backups');
const HORA = Math.min(23, Math.max(0, Number(process.env.BACKUP_HOUR ?? 22)));
const MANTER_DIAS = Math.max(3, Number(process.env.BACKUP_KEEP_DAYS) || 30);
const ATIVO = String(process.env.BACKUP_AUTO ?? 'true').toLowerCase() !== 'false';
const ARQUIVO_STATUS = path.join(PASTA, 'status.json');

let emAndamento = false;

const lerStatus = () => {
    try { return JSON.parse(fs.readFileSync(ARQUIVO_STATUS, 'utf8')); } catch { return { historico: [] }; }
};
const gravarStatus = (status) => {
    try { fs.mkdirSync(PASTA, { recursive: true }); fs.writeFileSync(ARQUIVO_STATUS, JSON.stringify(status, null, 2)); } catch (e) { log.warn(`Não foi possível gravar o status do backup: ${e.message}`); }
};

/** Relê o arquivo e confere coleção por coleção com o banco. */
const verificar = async (arquivo) => {
    const texto = fs.readFileSync(arquivo, 'utf8');
    const { collections } = parseBackupFiles([{ name: path.basename(arquivo), text: texto }]);
    const divergencias = [];
    let total = 0;
    for (const nome of Object.keys(COLLECTIONS)) {
        const noArquivo = (collections[nome] || []).length;
        let noBanco = 0;
        try { noBanco = await mongoose.connection.db.collection(nome).countDocuments(); } catch { /* coleção inexistente */ }
        total += noArquivo;
        // tolera diferença de alguns registros criados durante o próprio backup
        if (Math.abs(noBanco - noArquivo) > 5) divergencias.push(`${COLLECTIONS[nome]}: arquivo ${noArquivo}, banco ${noBanco}`);
    }
    return { ok: divergencias.length === 0, total, divergencias };
};

/** Faz um backup agora. Usado pelo agendamento e pelo botão "Fazer backup agora". */
const executarBackup = async (motivo = 'automático') => {
    if (emAndamento) return { ok: false, message: 'Já existe um backup em andamento.' };
    emAndamento = true;
    const inicio = Date.now();
    const status = lerStatus();
    try {
        fs.mkdirSync(PASTA, { recursive: true });
        const conteudo = await exportAll();
        const carimbo = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const arquivo = path.join(PASTA, `gap-backup-${carimbo}.json`);
        fs.writeFileSync(arquivo, toEJSONString(conteudo));   // EJSON preserva ObjectId e datas

        const checagem = await verificar(arquivo);
        const totalFotos = require('./productPhotos').espelharNoBackup(PASTA);   // cópia das fotos (só as novas)
        const tamanho = fs.statSync(arquivo).size;
        const registro = {
            quando: new Date().toISOString(), motivo, arquivo: path.basename(arquivo), tamanhoKB: Math.round(tamanho / 1024),
            registros: checagem.total, fotos: totalFotos, verificado: checagem.ok, divergencias: checagem.divergencias, duracaoMs: Date.now() - inicio,
        };
        status.ultimo = registro;
        if (checagem.ok) status.ultimoOk = registro;
        status.historico = [registro, ...(status.historico || [])].slice(0, 30);
        gravarStatus(status);
        limparAntigos();

        if (checagem.ok) log.info(`Backup ${motivo} concluído e verificado: ${registro.arquivo} (${registro.registros} registros, ${registro.tamanhoKB} KB)`);
        else log.error(`Backup gravado mas a verificação encontrou divergências: ${checagem.divergencias.join('; ')}`);
        return { ok: checagem.ok, ...registro };
    } catch (error) {
        const registro = { quando: new Date().toISOString(), motivo, erro: error.message, verificado: false };
        status.ultimo = registro;
        status.historico = [registro, ...(status.historico || [])].slice(0, 30);
        gravarStatus(status);
        log.error(`Backup ${motivo} FALHOU: ${error.message}`);
        return { ok: false, ...registro };
    } finally {
        emAndamento = false;
    }
};

const limparAntigos = () => {
    try {
        const limite = Date.now() - MANTER_DIAS * 24 * 3600 * 1000;
        for (const f of fs.readdirSync(PASTA)) {
            if (!/^gap-backup-.*\.json$/.test(f)) continue;
            const caminho = path.join(PASTA, f);
            if (fs.statSync(caminho).mtimeMs < limite) fs.unlinkSync(caminho);
        }
    } catch { /* pasta ausente */ }
};

/** Situação para a tela de Configurações. */
const situacao = () => {
    const status = lerStatus();
    const ultimoOk = status.ultimoOk ? new Date(status.ultimoOk.quando) : null;
    const horasDesde = ultimoOk ? (Date.now() - ultimoOk.getTime()) / 3600000 : null;
    let arquivos = [];
    try { arquivos = fs.readdirSync(PASTA).filter((f) => /^gap-backup-.*\.json$/.test(f)).sort().reverse(); } catch { /* sem pasta */ }
    return {
        ativo: ATIVO, hora: HORA, manterDias: MANTER_DIAS, pasta: PASTA,
        ultimo: status.ultimo || null, ultimoOk: status.ultimoOk || null,
        atrasado: ATIVO && (horasDesde === null || horasDesde > 30),   // mais de um dia sem backup verificado
        arquivos: arquivos.slice(0, 10), totalArquivos: arquivos.length,
        historico: (status.historico || []).slice(0, 10),
    };
};

/** Liga o agendamento: confere a cada 10 minutos se já passou da hora e se o backup do dia foi feito. */
const iniciarBackupAutomatico = () => {
    if (!ATIVO) { log.warn('Backup automático DESLIGADO (BACKUP_AUTO=false).'); return; }
    log.info(`Backup automático ativo: todos os dias a partir das ${HORA}h, guardando ${MANTER_DIAS} dias em ${PASTA}`);
    const checar = () => {
        const agora = new Date();
        const status = lerStatus();
        const ultimo = status.ultimoOk ? new Date(status.ultimoOk.quando) : null;
        const fezHoje = ultimo && ultimo.toDateString() === agora.toDateString();
        const atrasado = !ultimo || Date.now() - ultimo.getTime() > 26 * 3600000;   // computador ficou desligado na hora marcada
        if ((agora.getHours() >= HORA && !fezHoje) || atrasado) executarBackup(atrasado && agora.getHours() < HORA ? 'recuperação (estava atrasado)' : 'automático');
    };
    setTimeout(checar, 60 * 1000).unref();           // primeira checagem 1 minuto após ligar
    setInterval(checar, 10 * 60 * 1000).unref();
};

module.exports = { executarBackup, situacao, iniciarBackupAutomatico, verificar, PASTA };
