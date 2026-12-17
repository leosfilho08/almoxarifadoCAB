/**
 * Fotos dos produtos: enviar, excluir e sugerir pelo código de barras.
 */
const Product = require('../models/Product');
const fotos = require('../utils/productPhotos');
const { registrarAuditoria } = require('../utils/audit');
const log = require('../utils/logger');

const TEMPO_LIMITE = Number(process.env.PHOTO_LOOKUP_TIMEOUT) || 7000;

/** POST /products/:id/photo — recebe foto e miniatura já processadas. */
exports.upload = async (req, res, next) => {
    try {
        const produto = await Product.findById(req.params.id);
        if (!produto) return res.status(404).json({ message: 'Produto não encontrado.' });
        const foto = req.files?.photo?.[0];
        const mini = req.files?.thumb?.[0];
        if (!foto || !mini) return res.status(400).json({ message: 'Envie a foto e a miniatura.' });

        const nova = fotos.gravarFoto(produto._id, foto, mini, req.body?.source, req.body?.credit);
        const anterior = produto.photo?.url ? { ...produto.photo.toObject?.() || produto.photo } : null;
        produto.photo = nova;
        await produto.save();
        if (anterior) fotos.apagarArquivos(anterior);

        registrarAuditoria(req, { acao: anterior ? 'trocar_foto' : 'adicionar_foto', entidade: 'produto', entidadeId: produto._id, descricao: `${anterior ? 'Trocou' : 'Adicionou'} a foto de "${produto.name}" (${nova.sizeKB} KB, ${nova.source})` });
        res.json({ photo: nova });
    } catch (error) {
        if (error.statusCode) return res.status(error.statusCode).json({ message: error.message });
        next(error);
    }
};

/** DELETE /products/:id/photo */
exports.remove = async (req, res, next) => {
    try {
        const produto = await Product.findById(req.params.id);
        if (!produto) return res.status(404).json({ message: 'Produto não encontrado.' });
        if (produto.photo?.url) fotos.apagarArquivos(produto.photo);
        produto.photo = { url: '', thumbUrl: '', source: '' };
        await produto.save();
        registrarAuditoria(req, { acao: 'excluir_foto', entidade: 'produto', entidadeId: produto._id, descricao: `Excluiu a foto de "${produto.name}"` });
        res.json({ photo: null });
    } catch (error) { next(error); }
};

const buscarJson = async (url, headers = {}) => {
    const controle = new AbortController();
    const t = setTimeout(() => controle.abort(), TEMPO_LIMITE);
    try {
        const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'GAP-CAB/3 (almoxarifado escolar)', ...headers }, signal: controle.signal });
        if (!r.ok) return null;
        return await r.json();
    } finally { clearTimeout(t); }
};

/**
 * GET /products/photo-suggestion?ean=7891234567895
 * Procura a foto pelo CÓDIGO DE BARRAS (muito mais preciso que pelo nome).
 *  1. Cosmos/Bluesoft, se houver COSMOS_TOKEN no .env (base brasileira);
 *  2. Open Food Facts (gratuita; boa para limpeza, copa e higiene).
 * Só SUGERE: quem cadastra confere e confirma.
 */
exports.suggest = async (req, res) => {
    const ean = String(req.query.ean || '').replace(/\D/g, '');
    if (ean.length < 8 || ean.length > 14) return res.status(400).json({ message: 'Código de barras inválido (precisa ter de 8 a 14 dígitos).' });
    const sugestoes = [];
    try {
        if (process.env.COSMOS_TOKEN) {
            const c = await buscarJson(`https://api.cosmos.bluesoft.com.br/gtins/${ean}.json`, { 'X-Cosmos-Token': process.env.COSMOS_TOKEN });
            if (c?.thumbnail) sugestoes.push({ url: c.thumbnail, fonte: 'Cosmos (Bluesoft)', nome: c.description || '' });
        }
    } catch (e) { log.warn(`Cosmos indisponível: ${e.message}`); }
    try {
        const o = await buscarJson(`https://world.openfoodfacts.org/api/v2/product/${ean}.json?fields=product_name,brands,image_front_url,image_url`);
        const url = o?.product?.image_front_url || o?.product?.image_url;
        if (url) sugestoes.push({ url, fonte: 'Open Food Facts', nome: [o.product.product_name, o.product.brands].filter(Boolean).join(' — ') });
    } catch (e) { log.warn(`Open Food Facts indisponível: ${e.message}`); }

    if (!sugestoes.length) {
        return res.json({ sugestoes: [], message: 'Nenhuma foto encontrada para este código de barras. Tire uma foto pelo celular ou envie um arquivo.' });
    }
    res.json({ sugestoes });
};

/**
 * GET /products/photo-suggestion-name?q=nome do produto[&term=termo manual]
 * Procura imagens livres (Openverse e Wikimedia Commons) pelo NOME. Só sugere: quem cadastra confere e aprova.
 */
exports.suggestByName = async (req, res) => {
    const q = String(req.query.q || '').slice(0, 200);
    if (q.trim().length < 3 && !req.query.term) return res.status(400).json({ message: 'Informe o nome do produto.' });
    res.json(await require('../utils/imagensPorNome').buscarImagens(q, { termoManual: String(req.query.term || '').slice(0, 80) }));
};

/** Endereços de imagem permitidos no intermediário (evita usar o servidor para baixar qualquer coisa). */
const HOSTS_PERMITIDOS = [/^api\.openverse\.org$/i, /^upload\.wikimedia\.org$/i, /\.openfoodfacts\.org$/i, /^images\.openfoodfacts\.org$/i, /\.bluesoft\.com\.br$/i, /^cdn-cosmos\.bluesoft\.com\.br$/i];

/**
 * GET /products/photo-proxy?url=... — baixa a imagem sugerida para o navegador processar.
 * Necessário porque os sites de imagem não permitem leitura direta pelo navegador.
 */
exports.proxy = async (req, res) => {
    let alvo;
    try { alvo = new URL(String(req.query.url || '')); } catch { return res.status(400).json({ message: 'Endereço inválido.' }); }
    if (alvo.protocol !== 'https:' || !HOSTS_PERMITIDOS.some((r) => r.test(alvo.hostname))) {
        return res.status(400).json({ message: 'Origem da imagem não permitida.' });
    }
    const controle = new AbortController();
    const t = setTimeout(() => controle.abort(), TEMPO_LIMITE);
    try {
        const r = await fetch(alvo, { signal: controle.signal, headers: { 'User-Agent': 'GAP-CAB/3 (almoxarifado escolar)' } });
        const tipo = r.headers.get('content-type') || '';
        if (!r.ok || !tipo.startsWith('image/')) return res.status(502).json({ message: 'Não foi possível baixar a imagem.' });
        const dados = Buffer.from(await r.arrayBuffer());
        if (dados.length > 10 * 1024 * 1024) return res.status(413).json({ message: 'Imagem grande demais.' });
        res.setHeader('Content-Type', tipo);
        res.setHeader('Cache-Control', 'private, max-age=300');
        res.send(dados);
    } catch {
        res.status(504).json({ message: 'A imagem demorou demais para responder (servidor sem internet?).' });
    } finally { clearTimeout(t); }
};
