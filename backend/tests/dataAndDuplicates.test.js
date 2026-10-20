const { test, describe } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { preparar, similaridade } = require('../utils/similar');
const { copiarFaltantes } = require('../config/dataDir');

describe('Duplicados: semelhança de nomes', () => {
    test('mesmo nome com outra grafia é idêntico', () => {
        assert.strictEqual(preparar('Caneta esferográfica azul').chave, preparar('CANETA ESFEROGRAFICA AZUL').chave);
        assert.strictEqual(similaridade(preparar('Detergente neutro 500ml'), preparar('Detergente Neutro 500 ml')), 1);
    });
    test('cores diferentes ficam abaixo de 90% (não são pré-marcadas para mesclar)', () => {
        assert.ok(similaridade(preparar('Caneta esferográfica azul'), preparar('Caneta esferográfica preta')) < 0.9);
    });
    test('produtos sem relação ficam bem abaixo do limite', () => {
        assert.ok(similaridade(preparar('Papel A4 75g'), preparar('Detergente neutro')) < 0.3);
    });
});

describe('Pasta de dados', () => {
    test('migra só o que falta e não apaga a origem', () => {
        const origem = fs.mkdtempSync(path.join(os.tmpdir(), 'gap-orig-'));
        const destino = fs.mkdtempSync(path.join(os.tmpdir(), 'gap-dest-'));
        fs.writeFileSync(path.join(origem, 'a.webp'), 'A');
        fs.mkdirSync(path.join(origem, 'fotos'));
        fs.writeFileSync(path.join(origem, 'fotos', 'b.webp'), 'B');
        fs.writeFileSync(path.join(destino, 'a.webp'), 'JA-EXISTIA');
        assert.strictEqual(copiarFaltantes(origem, destino), 1);
        assert.strictEqual(fs.readFileSync(path.join(destino, 'a.webp'), 'utf8'), 'JA-EXISTIA', 'não sobrescreve');
        assert.ok(fs.existsSync(path.join(destino, 'fotos', 'b.webp')));
        assert.ok(fs.existsSync(path.join(origem, 'a.webp')), 'a origem continua intacta');
    });
    test('pasta inexistente não quebra', () => {
        assert.strictEqual(copiarFaltantes('/caminho/que/nao/existe', fs.mkdtempSync(path.join(os.tmpdir(), 'gap-x-'))), 0);
    });
});
