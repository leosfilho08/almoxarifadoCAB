/**
 * Fotos dos produtos.
 *
 * A foto chega PRONTA do navegador: quadrada (600×600), com miniatura (200×200),
 * em WebP ou JPEG e sem os dados ocultos do celular (localização, modelo, data).
 * Aqui o servidor só confere o que recebeu, grava em disco e apaga a versão anterior.
 *
 * Pasta: backend/uploads/produtos (ou PHOTOS_DIR). O backup automático mantém uma
 * cópia espelhada em backups/fotos, e a inicialização restaura fotos que sumirem.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PASTA = process.env.PHOTOS_DIR || path.join(__dirname, '..', 'uploads', 'produtos');
const URL_BASE = '/fotos/produtos';
const LIMITE_FOTO = 1024 * 1024;        // 1 MB após o processamento no navegador (normal: ~50 KB)
const LIMITE_MINIATURA = 256 * 1024;

const garantirPasta = () => fs.mkdirSync(PASTA, { recursive: true });

/** Identifica o formato pelos primeiros bytes (não confia no nome nem no tipo informado). */
const formato = (buffer) => {
    if (!buffer || buffer.length < 12) return null;
    if (buffer.slice(0, 4).toString('ascii') === 'RIFF' && buffer.slice(8, 12).toString('ascii') === 'WEBP') return 'webp';
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
    if (buffer.slice(1, 4).toString('ascii') === 'PNG') return 'png';
    return null;
};

/** Valida e grava foto + miniatura. Devolve os dados para o cadastro do produto. */
const gravarFoto = (productId, foto, miniatura, origem = 'manual', credito = '') => {
    const tipoFoto = formato(foto?.buffer);
    const tipoMini = formato(miniatura?.buffer);
    if (!tipoFoto || !tipoMini) throw Object.assign(new Error('Formato de imagem não aceito. Use JPG, PNG, WebP ou foto do celular.'), { statusCode: 400 });
    if (foto.buffer.length > LIMITE_FOTO || miniatura.buffer.length > LIMITE_MINIATURA) {
        throw Object.assign(new Error('A imagem processada ficou grande demais. Tente outra foto.'), { statusCode: 400 });
    }
    garantirPasta();
    const marca = crypto.randomBytes(4).toString('hex');            // muda o nome a cada troca (evita foto antiga em cache)
    const nome = `${productId}-${marca}.${tipoFoto}`;
    const nomeMini = `${productId}-${marca}-mini.${tipoMini}`;
    fs.writeFileSync(path.join(PASTA, nome), foto.buffer);
    fs.writeFileSync(path.join(PASTA, nomeMini), miniatura.buffer);
    return {
        url: `${URL_BASE}/${nome}`,
        thumbUrl: `${URL_BASE}/${nomeMini}`,
        source: ['manual', 'camera', 'codigo_de_barras', 'internet'].includes(origem) ? origem : 'manual',
        credit: origem === 'internet' ? String(credito || '').slice(0, 300) : '',
        sizeKB: Math.round(foto.buffer.length / 1024),
        updatedAt: new Date(),
    };
};

/** Apaga os arquivos de uma foto (ao trocar ou excluir). */
const apagarArquivos = (photo) => {
    for (const url of [photo?.url, photo?.thumbUrl]) {
        if (!url) continue;
        const arquivo = path.join(PASTA, path.basename(url));
        try { if (arquivo.startsWith(PASTA)) fs.unlinkSync(arquivo); } catch { /* já não existia */ }
    }
};

/** Espelha as fotos na pasta de backup (copia só o que é novo) e devolve quantas existem. */
const espelharNoBackup = (pastaBackup) => {
    try {
        if (!fs.existsSync(PASTA)) return 0;
        const destino = path.join(pastaBackup, 'fotos');
        fs.mkdirSync(destino, { recursive: true });
        const atuais = new Set(fs.readdirSync(PASTA));
        for (const f of atuais) {
            const d = path.join(destino, f);
            if (!fs.existsSync(d)) fs.copyFileSync(path.join(PASTA, f), d);
        }
        return atuais.size;
    } catch { return 0; }
};

/** Na inicialização: recupera do backup as fotos que o cadastro cita e não estão na pasta. */
const recuperarDoBackup = async (pastaBackup) => {
    try {
        const Product = require('../models/Product');
        const origem = path.join(pastaBackup, 'fotos');
        if (!fs.existsSync(origem)) return 0;
        garantirPasta();
        const Patrimony = require('../models/Patrimony');
        const filtroFoto = { 'photo.url': { $exists: true, $ne: '' } };
        // fotos de produtos E de bens patrimoniais ficam na mesma pasta e voltam do mesmo backup
        const comFoto = [...await Product.find(filtroFoto).select('photo').lean(), ...await Patrimony.find(filtroFoto).select('photo').lean()];
        let recuperadas = 0;
        for (const p of comFoto) {
            for (const url of [p.photo?.url, p.photo?.thumbUrl]) {
                if (!url) continue;
                const nome = path.basename(url);
                const alvo = path.join(PASTA, nome);
                const copia = path.join(origem, nome);
                if (!fs.existsSync(alvo) && fs.existsSync(copia)) { fs.copyFileSync(copia, alvo); recuperadas++; }
            }
        }
        return recuperadas;
    } catch { return 0; }
};

module.exports = { PASTA, URL_BASE, gravarFoto, apagarArquivos, espelharNoBackup, recuperarDoBackup, formato };
