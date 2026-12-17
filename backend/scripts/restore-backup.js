#!/usr/bin/env node
/**
 * RESTAURAÇÃO DE BACKUP — GAP / Colégio Americano Batista
 *
 * Uso (dentro da pasta backend):
 *   npm run restore -- <pasta-ou-arquivos> [--replace] [--yes] [--check]
 *   --check  só CONFERE o backup (contagens, referências quebradas, usuários) e não grava nada
 *
 * Exemplos:
 *   npm run restore -- C:\backup-gap                  (pasta com os .json exportados pelo Compass)
 *   npm run restore -- C:\backup-gap --replace --yes  (apaga as coleções do backup e recria)
 *   npm run restore -- C:\dump\sga                    (pasta gerada pelo mongodump, arquivos .bson)
 *   npm run restore -- gap_backup_2025-01-10.json     (backup baixado pela tela Configurações)
 *
 * Modos:
 *   (padrão) merge   → insere/atualiza documentos pelo _id; mantém o que já existe no banco.
 *   --replace        → limpa cada coleção presente no backup antes de inserir (recomendado em banco novo).
 */
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { connectDB, mongoose } = require('./_bootstrap');
const { parseBackupFiles, restoreCollections, analisarBackup, verificarRestauracao, COLLECTIONS } = require('../utils/backupRestore');

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const targets = args.filter((a) => !a.startsWith('--'));
const mode = flags.has('--replace') ? 'replace' : 'merge';

const collectFiles = (p) => {
    const abs = path.resolve(p);
    if (!fs.existsSync(abs)) throw new Error(`Caminho não encontrado: ${abs}`);
    const stat = fs.statSync(abs);
    if (stat.isFile()) return [abs];
    return fs.readdirSync(abs).flatMap((f) => collectFiles(path.join(abs, f)))
        .filter((f) => /\.(json|ndjson|bson)(\.gz)?$/i.test(f));
};

// Pergunta no terminal; se não houver entrada (EOF / execução automática), responde "não"
const ask = (q) => new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    let answered = false;
    rl.question(q, (ans) => { answered = true; rl.close(); resolve(ans); });
    rl.on('close', () => { if (!answered) { console.log('\n(sem resposta — use --yes para confirmar automaticamente)'); resolve(''); } });
});

(async () => {
    if (!targets.length) {
        console.log('Informe a pasta ou os arquivos do backup. Ex.: npm run restore -- C:\\backup-gap [--replace]');
        process.exit(1);
    }
    const files = targets.flatMap(collectFiles);
    if (!files.length) {
        console.log('Nenhum arquivo .json/.bson encontrado.');
        process.exit(1);
    }

    console.log(`\nLendo ${files.length} arquivo(s)...`);
    const { collections, ignored } = parseBackupFiles(files.map((f) => ({ name: path.basename(f), buffer: fs.readFileSync(f) })));

    console.log('\nConteúdo reconhecido:');
    for (const [col, docs] of Object.entries(collections)) {
        console.log(`  • ${COLLECTIONS[col].padEnd(32)} (${col}): ${docs.length} documento(s)`);
    }
    if (ignored.length) console.log(`\nArquivos ignorados (coleção não reconhecida): ${ignored.join(', ')}`);

    await connectDB();
    const analise = await analisarBackup(collections);
    console.log(analise.avisos.length ? '\nConferência do backup:' : '\nConferência do backup: nenhum problema encontrado.');
    analise.avisos.forEach((a) => console.log(`  ${a.nivel === 'erro' ? '✖' : '⚠'} ${a.texto}`));
    if (flags.has('--check')) { console.log(`\n(--check) Nada foi gravado.${analise.ok ? '' : ' Há problema grave: corrija antes de restaurar.'}`); await mongoose.disconnect(); process.exit(analise.ok ? 0 : 2); }
    console.log(`\nModo: ${mode === 'replace' ? 'SUBSTITUIR (apaga as coleções acima antes de inserir)' : 'MESCLAR (insere/atualiza pelo _id)'}`);
    if (!flags.has('--yes')) {
        const ans = await ask('Confirmar restauração? (s/N) ');
        if (!/^s(im)?$/i.test(ans.trim())) { console.log('Cancelado.'); process.exit(0); }
    }

    const summary = await restoreCollections(collections, { mode });
    console.log('\nResultado:');
    for (const r of summary) {
        console.log(`  ✔ ${r.label.padEnd(32)} recebidos ${r.received} | inseridos ${r.inserted} | atualizados ${r.updated}`);
        r.errors.forEach((e) => console.log(`     ⚠ ${e}`));
    }

    const ver = await verificarRestauracao(collections, mode);
    console.log(`\nConferência final: ${ver.ok ? 'tudo bate com o backup ✔' : 'ATENÇÃO — diferenças:'}`);
    ver.linhas.filter((l) => !l.ok).forEach((l) => console.log(`  ✖ ${l.label}: esperado ${l.esperado}, no banco ${l.noBanco}`));

    // Completa campos que não existiam em versões anteriores (ex.: looseQuantity)
    await require('../config/migrations').normalizeLegacyData();

    // Recria os índices após a carga
    require('fs').readdirSync(path.join(__dirname, '..', 'models')).forEach((f) => require(path.join(__dirname, '..', 'models', f)));
    await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes().catch(() => null)));
    console.log('\nRestauração concluída. Inicie o sistema com "npm start".');
    await mongoose.disconnect();
})().catch(async (e) => {
    console.error(`\n✖ Erro: ${e.message}`);
    await mongoose.disconnect().catch(() => null);
    process.exit(1);
});
