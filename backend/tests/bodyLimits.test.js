const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const bodyLimits = require('../middleware/bodyLimits');
const errorHandler = require('../middleware/errorHandler');

async function enviar(rota, megas) {
    const app = express();
    bodyLimits(app);
    app.post('*', (req, res) => res.json({ lido: req.body.texto.length }));
    app.use(errorHandler);
    const srv = app.listen(0);
    const erro = console.error; console.error = () => {};
    try {
        const r = await fetch(`http://127.0.0.1:${srv.address().port}${rota}`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ texto: 'a'.repeat(Math.round(megas * 1024 * 1024)) }),
        });
        return { status: r.status, corpo: await r.json() };
    } finally { console.error = erro; srv.close(); }
}

test('rota comum aceita envios pequenos e recusa os grandes com aviso em português', async () => {
    assert.strictEqual((await enviar('/api/orders', 0.5)).status, 200);
    const r = await enviar('/api/orders', 2);
    assert.strictEqual(r.status, 413);
    assert.match(r.corpo.message, /grande demais/);
});

test('rotas de lote aceitam envios maiores', async () => {
    assert.strictEqual((await enviar('/api/productEntries/finalize-import', 5)).status, 200);
    assert.strictEqual((await enviar('/api/entry-drafts', 5)).status, 200);
    assert.strictEqual((await enviar('/api/admin/import', 15)).status, 200);
    assert.strictEqual((await enviar('/api/productEntries', 11)).status, 413);
});
