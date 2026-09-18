#!/usr/bin/env node
/**
 * BACKUP — gera uma pasta com um arquivo .json por coleção (mesmo formato do MongoDB Compass).
 * Uso:  npm run backup            → backend/backups/backup_AAAA-MM-DD_HH-MM/
 *       npm run backup -- D:\bkp  → pasta de destino escolhida
 */
const fs = require('fs');
const path = require('path');
const { connectDB, mongoose } = require('./_bootstrap');
const { exportAll, toEJSONString } = require('../utils/backupRestore');

(async () => {
    await connectDB();
    const data = await exportAll();
    const stamp = new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', '-');
    const dest = path.resolve(process.argv[2] || path.join(__dirname, '..', 'backups', `backup_${stamp}`));
    fs.mkdirSync(dest, { recursive: true });
    const dbName = data.meta.database;
    for (const [col, docs] of Object.entries(data.collections)) {
        fs.writeFileSync(path.join(dest, `${dbName}.${col}.json`), toEJSONString(docs, 2));
        console.log(`  ✔ ${col}: ${docs.length}`);
    }
    console.log(`\nBackup salvo em: ${dest}`);
    await mongoose.disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
