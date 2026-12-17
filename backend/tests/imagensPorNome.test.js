const { test, describe, beforeEach } = require('node:test');
const assert = require('node:assert');
const { termoDeBusca, buscarImagens, textoCredito, limparCache } = require('../utils/imagensPorNome');

describe('Imagens pelo nome do produto', () => {
    beforeEach(limparCache);
    test('o termo de busca tira códigos, medidas e palavras soltas', () => {
        assert.strictEqual(termoDeBusca('PINCEL ATOMICO PILOT 1100-P AZUL'), 'pincel atomico pilot azul');
        assert.strictEqual(termoDeBusca('Papel Sulfite A4 75g (Chamex) 500 fls'), 'papel sulfite chamex');
        assert.strictEqual(termoDeBusca('CANETA ESFEROGRÁFICA BIC CRISTAL AZUL CX C/ 50 UN').split(' ').length <= 5, true);
        assert.strictEqual(termoDeBusca('12 3'), '');
    });
    const openverse = { results: [
        { id: 'a', title: 'Pincel', thumbnail: 'https://api.openverse.org/v1/images/a/thumb/', creator: 'Maria', license: 'by', license_version: '2.0', license_url: 'https://creativecommons.org/licenses/by/2.0/', foreign_landing_url: 'https://flickr.com/x', filetype: 'jpg' },
        { id: 'b', title: 'Fora do padrão', thumbnail: 'http://evil.example/x.jpg', license: 'by' },
        { id: 'c', title: 'GIF', thumbnail: 'https://api.openverse.org/v1/images/c/thumb/', filetype: 'gif', license: 'by' },
    ] };
    const commons = { query: { pages: [
        { title: 'File:Marker pen.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/x/640px-Marker.jpg', mime: 'image/jpeg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Marker_pen.jpg', extmetadata: { Artist: { value: '<a href="x">João</a>' }, LicenseShortName: { value: 'CC BY-SA 4.0' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' } } }] },
        { title: 'File:Doc.pdf', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/x/doc.png', mime: 'application/pdf' }] },
    ] } };
    const falso = async (url) => (url.includes('openverse') ? openverse : commons);

    test('junta as duas fontes, com autor e licença, e descarta endereços e formatos indevidos', async () => {
        const r = await buscarImagens('PINCEL ATOMICO PILOT 1100-P AZUL', { json: falso });
        assert.strictEqual(r.termo, 'pincel atomico pilot azul');
        assert.deepStrictEqual(r.sugestoes.map((s) => s.fonte), ['Openverse', 'Wikimedia Commons']);
        assert.strictEqual(r.sugestoes[0].autor, 'Maria'); assert.strictEqual(r.sugestoes[0].licenca, 'BY 2.0');
        assert.strictEqual(r.sugestoes[1].autor, 'João'); assert.strictEqual(r.sugestoes[1].licenca, 'CC BY-SA 4.0');
        assert.match(textoCredito(r.sugestoes[1]), /João · CC BY-SA 4\.0 · via Wikimedia Commons/);
    });
    test('usa o cache e não consulta de novo o mesmo termo', async () => {
        let chamadas = 0; const contando = async (u) => { chamadas++; return falso(u); };
        await buscarImagens('pincel pilot', { json: contando }); await buscarImagens('PINCEL PILOT', { json: contando });
        assert.strictEqual(chamadas, 2);
    });
    test('falha de rede não derruba: devolve aviso', async () => {
        const r = await buscarImagens('caneta azul', { json: async () => { throw new Error('ENOTFOUND'); } });
        assert.deepStrictEqual(r.sugestoes, []); assert.match(r.aviso, /internet/);
    });
    test('limite do serviço vira um aviso amigável', async () => {
        const r = await buscarImagens('caneta azul', { json: async () => { throw Object.assign(new Error('x'), { limite: true }); } });
        assert.match(r.aviso, /aguardar/);
    });
    test('termo manual substitui o automático', async () => {
        const urls = []; await buscarImagens('XYZ 123', { termoManual: 'grampeador', json: async (u) => { urls.push(u); return { results: [] }; } });
        assert.ok(urls.length === 2 && urls.every((u) => /grampeador/.test(u)));
    });
});
