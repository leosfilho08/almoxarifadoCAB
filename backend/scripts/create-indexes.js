#!/usr/bin/env node
// Cria/atualiza todos os índices do banco (performance). Uso: npm run create-indexes
const { connectDB, mongoose } = require('./_bootstrap');
const path = require('path');
const fs = require('fs');

(async () => {
    await connectDB();
    const dir = path.join(__dirname, '..', 'models');
    fs.readdirSync(dir).forEach((f) => require(path.join(dir, f)));
    for (const m of Object.values(mongoose.models)) {
        try { await m.createIndexes(); console.log(`  ✔ ${m.modelName}`); } catch (e) { console.log(`  ⚠ ${m.modelName}: ${e.message}`); }
    }
    await mongoose.disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
