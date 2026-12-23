const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const { COLLECTIONS, normalizeName } = require('../utils/backupRestore');

test('toda coleção que o sistema grava entra no backup', () => {
    const pasta = path.join(__dirname, '..', 'models');
    for (const f of fs.readdirSync(pasta)) if (f.endsWith('.js')) require(path.join(pasta, f));
    const fora = Object.values(mongoose.models).map((m) => m.collection.name).filter((n) => !COLLECTIONS[n]);
    assert.deepEqual(fora, [], `fora do backup: ${fora.join(', ')}`);
});

test('arquivos exportados pelo Compass são reconhecidos, inclusive com o nome antigo', () => {
    assert.equal(normalizeName('gap.purchaserequests.json'), 'purchaserequests');
    assert.equal(normalizeName('gap.notafiscals.json'), 'notafiscals');
    assert.equal(normalizeName('notasfiscais.json'), 'notafiscals');
    assert.equal(normalizeName('gap.equipmentloans.json'), 'equipmentloans');
});
