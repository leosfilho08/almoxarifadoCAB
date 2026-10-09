const { test, describe } = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');
const fs = require('fs');
process.env.PHOTOS_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'gap-fotos-'));
const fotos = require('../utils/productPhotos');

const webp = (tamanho = 2000) => { const b = Buffer.alloc(tamanho); b.write('RIFF', 0); b.write('WEBP', 8); return b; };
const jpg = (tamanho = 2000) => { const b = Buffer.alloc(tamanho); b[0] = 0xff; b[1] = 0xd8; b[2] = 0xff; return b; };

describe('Fotos dos produtos', () => {
    test('reconhece o formato pelos bytes, não pelo nome', () => {
        assert.strictEqual(fotos.formato(webp()), 'webp');
        assert.strictEqual(fotos.formato(jpg()), 'jpg');
        assert.strictEqual(fotos.formato(Buffer.from('<script>alert(1)</script>')), null);
    });
    test('grava foto e miniatura e devolve os endereços', () => {
        const r = fotos.gravarFoto('abc123', { buffer: webp() }, { buffer: webp(500) }, 'camera');
        assert.match(r.url, /^\/fotos\/produtos\/abc123-[0-9a-f]+\.webp$/);
        assert.match(r.thumbUrl, /-mini\.webp$/);
        assert.strictEqual(r.source, 'camera');
        assert.ok(fs.existsSync(path.join(fotos.PASTA, path.basename(r.url))));
    });
    test('recusa arquivo que não é imagem', () => {
        assert.throws(() => fotos.gravarFoto('x', { buffer: Buffer.from('nao sou imagem, sou um texto qualquer') }, { buffer: webp() }), /Formato de imagem não aceito/);
    });
    test('recusa foto processada grande demais (acima de 1 MB)', () => {
        assert.throws(() => fotos.gravarFoto('x', { buffer: webp(1.5 * 1024 * 1024) }, { buffer: webp() }), /grande demais/);
    });
    test('ao excluir, apaga os dois arquivos', () => {
        const r = fotos.gravarFoto('del1', { buffer: jpg() }, { buffer: jpg(400) });
        fotos.apagarArquivos(r);
        assert.ok(!fs.existsSync(path.join(fotos.PASTA, path.basename(r.url))));
        assert.ok(!fs.existsSync(path.join(fotos.PASTA, path.basename(r.thumbUrl))));
    });
    test('espelha no backup só o que é novo', () => {
        const destino = fs.mkdtempSync(path.join(os.tmpdir(), 'gap-bkp-'));
        fotos.gravarFoto('esp1', { buffer: webp() }, { buffer: webp(300) });
        const n = fotos.espelharNoBackup(destino);
        assert.ok(n >= 2);
        assert.ok(fs.readdirSync(path.join(destino, 'fotos')).length >= 2);
    });
});
