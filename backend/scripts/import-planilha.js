#!/usr/bin/env node
/**
 * Importa os bens da planilha da Ficha Patrimonial (data/patrimonio_planilha.json),
 * criando os LOCAIS e SETORES automaticamente. Não sobrescreve bens já existentes.
 * Uso:  npm run import-planilha            (arquivo padrão)
 *       npm run import-planilha -- outro.json
 */
const { connectDB, mongoose } = require('./_bootstrap');
const { importPlanilha, DEFAULT_FILE } = require('../utils/planilhaImport');

(async () => {
    await connectDB();
    const file = process.argv[2] || DEFAULT_FILE;
    console.log(`Importando ${file} ...`);
    const r = await importPlanilha({ file });
    console.log(`\n  Bens na planilha:      ${r.total}`);
    console.log(`  Incluídos:             ${r.inserted}`);
    console.log(`  Completados (NF/class): ${r.completed}`);
    console.log(`  Já existentes:         ${r.skipped}`);
    console.log(`  Setores criados:       ${r.sectorsCreated}`);
    console.log(`  Locais criados:        ${r.locationsCreated}`);
    r.warnings.forEach((w) => console.log(`  ⚠ ${w}`));
    await mongoose.disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
