/**
 * Recuperação de fotos perdidas em atualizações anteriores.
 *
 * Até a versão 3.2 as fotos ficavam DENTRO da pasta do programa. Quem extraiu uma versão
 * nova em outra pasta deixou as fotos (e a cópia do backup) na pasta antiga. Esta rotina
 * procura essas pastas no computador e traz de volta as fotos que o cadastro ainda cita.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const Product = require('../models/Product');
const { PASTA } = require('./productPhotos');

const IGNORAR = new Set(['node_modules', '.git', '.cache', '.npm', '.local', 'snap', 'proc', 'sys', 'dist', '.config', 'AppData', 'Library']);

/** Fotos citadas no cadastro cujo arquivo não está na pasta de fotos. */
const fotosFaltando = async () => {
    const comFoto = await Product.find({ 'photo.url': { $exists: true, $ne: '' } }).select('name photo').lean();
    const faltando = [];
    for (const p of comFoto) {
        for (const url of [p.photo?.url, p.photo?.thumbUrl]) {
            if (url && !fs.existsSync(path.join(PASTA, path.basename(url)))) faltando.push({ produto: p.name, arquivo: path.basename(url) });
        }
    }
    return { totalComFoto: comFoto.length, faltando };
};

/** Procura pastas de fotos de instalações antigas (até 7 níveis abaixo das pastas iniciais). */
const procurarPastas = (inicios, { profundidade = 7, limiteMs = 20000 } = {}) => {
    const fim = Date.now() + limiteMs;
    const achadas = new Set();
    const visitar = (dir, nivel) => {
        if (nivel > profundidade || Date.now() > fim) return;
        let itens;
        try { itens = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
        for (const it of itens) {
            if (!it.isDirectory() || IGNORAR.has(it.name)) continue;
            const caminho = path.join(dir, it.name);
            const norm = caminho.replace(/\\/g, '/');
            if (/\/backend\/uploads\/produtos$/.test(norm) || /\/backend\/backups\/fotos$/.test(norm) || /\/GAP-dados\/(fotos|backups\/fotos)$/.test(norm)) {
                if (path.resolve(caminho) !== path.resolve(PASTA)) achadas.add(caminho);
                continue;
            }
            visitar(caminho, nivel + 1);
        }
    };
    for (const i of inicios) if (i && fs.existsSync(i)) visitar(i, 0);
    return [...achadas];
};

/** Traz de volta as fotos que faltam, a partir das pastas encontradas. */
const recuperarFotos = async ({ pastasExtras = [] } = {}) => {
    const { faltando } = await fotosFaltando();
    if (!faltando.length) return { faltavam: 0, recuperadas: 0, aindaFaltando: 0, pastas: [] };
    const inicios = [os.homedir(), path.join(__dirname, '..', '..', '..'), ...pastasExtras];
    const pastas = procurarPastas([...new Set(inicios.map((p) => path.resolve(p)))]);
    fs.mkdirSync(PASTA, { recursive: true });
    let recuperadas = 0;
    const restantes = [];
    for (const f of faltando) {
        const origem = pastas.map((p) => path.join(p, f.arquivo)).find((c) => fs.existsSync(c));
        if (origem) { fs.copyFileSync(origem, path.join(PASTA, f.arquivo)); recuperadas++; } else restantes.push(f);
    }
    return { faltavam: faltando.length, recuperadas, aindaFaltando: restantes.length, pastas, exemplosFaltando: restantes.slice(0, 10) };
};

module.exports = { fotosFaltando, recuperarFotos, procurarPastas };
