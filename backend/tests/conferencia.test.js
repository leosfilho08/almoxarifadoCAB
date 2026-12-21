const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { sugerir, progresso, validarDecisao, textoDoItem } = require('../utils/conferencia');

const P = (name, extra = {}) => ({ _id: name, name, description: '', unit: 'un', quantity: 5, category: { name: 'Limpeza' }, ...extra });
const catalogo = [P('Saco de lixo 55x65 preto 100 sacos'), P('Saco de lixo 100L reforçado'), P('Água sanitária 5L Olimpo'), P('Papel higiênico folha dupla'), P('Caneta azul')];

test('sugere o produto do sistema com nome parecido, do mais para o menos parecido', () => {
    const r = sugerir({ name: 'Saco de lixo Clean + Leve', spec: '55x65 cm, preto' }, catalogo);
    assert.ok(r.length >= 1);
    assert.strictEqual(r[0].name, 'Saco de lixo 55x65 preto 100 sacos');
    assert.strictEqual(r[0].quantity, 5);
    const agua = sugerir({ name: 'Água sanitária', brand: 'Olimpo', spec: '5 L' }, catalogo);
    assert.strictEqual(agua[0].name, 'Água sanitária 5L Olimpo');
});

test('sem parecido no catálogo não inventa sugestão', () => {
    assert.deepStrictEqual(sugerir({ name: 'Ultrasonic Pest Repeller' }, catalogo), []);
    assert.strictEqual(textoDoItem({ name: 'Rodo', brand: 'Bruxaxá', spec: '60 cm' }), 'Rodo Bruxaxá 60 cm');
});

test('progresso conta o que falta decidir', () => {
    const p = progresso([{ decision: 'Pendente' }, { decision: 'Vinculado' }, { decision: 'Novo' }, { decision: 'Ignorado' }, {}]);
    assert.deepStrictEqual(p, { total: 5, Pendente: 2, Vinculado: 1, Novo: 1, Ignorado: 1, feitas: 3 });
});

test('vincular exige o produto', () => {
    assert.match(validarDecisao({ decision: 'Vinculado' }), /produto/);
    assert.strictEqual(validarDecisao({ decision: 'Vinculado', productId: 'x' }), null);
    assert.strictEqual(validarDecisao({ decision: 'Novo' }), null);
    assert.match(validarDecisao({ decision: 'Qualquer' }), /inválida/);
});

test('arquivo que acompanha o sistema: 75 linhas únicas, todas com nome e quantidade', () => {
    const d = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'conferencia-almox-2026-12.json'), 'utf8'));
    assert.strictEqual(d.items.length, 75);
    assert.strictEqual(new Set(d.items.map((i) => i.ref)).size, 75);
    assert.ok(d.items.every((i) => i.name && i.quantity > 0 && i.unit));
    assert.ok(d.struck.length > 0);
});
