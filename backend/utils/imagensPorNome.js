/**
 * Sugestão de imagens PELO NOME do produto, só de fontes de licença livre:
 *  - Openverse (WordPress): fotos com licença Creative Commons / domínio público;
 *  - Wikimedia Commons: arquivos livres.
 * Só SUGERE (quem cadastra confere e aprova) e sempre devolve autor e licença para dar o crédito.
 * Sem chave: o Openverse limita consultas anônimas, por isso há cache e o uso é produto a produto.
 */
const TEMPO = Number(process.env.PHOTO_LOOKUP_TIMEOUT) || 8000;
const CACHE_MS = 24 * 3600 * 1000;
const cache = new Map();

const UNIDADES = new Set(['un', 'und', 'unid', 'cx', 'pct', 'pc', 'pç', 'kg', 'g', 'gr', 'ml', 'l', 'lt', 'mt', 'm', 'cm', 'mm', 'ref', 'fls', 'fl', 'c', 'com', 'de', 'da', 'do', 'p', 'para', 'tipo']);

/** "PINCEL ATOMICO PILOT 1100-P AZUL" → "pincel atomico pilot azul": tira códigos, medidas e palavras soltas. */
const termoDeBusca = (nome) => {
    const palavras = String(nome || '').toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, ' ').split(/\s+/).filter(Boolean);
    const uteis = palavras.filter((p) => !/\d/.test(p) && !UNIDADES.has(p) && p.length > 2);
    return uteis.slice(0, 5).join(' ');
};

const buscarJson = async (url, headers = {}) => {
    const c = new AbortController(); const t = setTimeout(() => c.abort(), TEMPO);
    try {
        const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'GAP-CAB/3 (almoxarifado escolar; imagens livres)', ...headers }, signal: c.signal });
        if (r.status === 429) throw Object.assign(new Error('limite'), { limite: true });
        if (!r.ok) return null;
        return await r.json();
    } finally { clearTimeout(t); }
};

const semTags = (h) => String(h || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&#\d+;|&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim();
const TIPOS = /^(jpe?g|png|webp)$/i;

const doOpenverse = async (termo, json) => {
    const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(termo)}&license_type=commercial,modification&mature=false&page_size=8`;
    const r = await json(url);
    return (r?.results || []).filter((i) => i.thumbnail && /^https:\/\/api\.openverse\.org\//.test(i.thumbnail) && (!i.filetype || TIPOS.test(i.filetype))).slice(0, 6).map((i) => ({
        url: i.thumbnail, fonte: 'Openverse', nome: i.title || termo, autor: i.creator || '',
        licenca: `${String(i.license || '').toUpperCase()} ${i.license_version || ''}`.trim(), licencaUrl: i.license_url || '', paginaOrigem: i.foreign_landing_url || '',
    }));
};

const daWikimedia = async (termo, json) => {
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=6&gsrsearch=${encodeURIComponent(termo + ' filetype:bitmap')}&prop=imageinfo&iiprop=url|extmetadata|mime&iiurlwidth=640&format=json&formatversion=2`;
    const r = await json(url);
    return (r?.query?.pages || []).map((p) => ({ p, i: p.imageinfo?.[0] })).filter(({ i }) => i?.thumburl && /^https:\/\/upload\.wikimedia\.org\//.test(i.thumburl) && /^image\/(jpeg|png|webp)$/.test(i.mime || '')).map(({ p, i }) => ({
        url: i.thumburl, fonte: 'Wikimedia Commons', nome: String(p.title || '').replace(/^File:/, '').replace(/\.[a-z]+$/i, ''), autor: semTags(i.extmetadata?.Artist?.value),
        licenca: semTags(i.extmetadata?.LicenseShortName?.value), licencaUrl: i.extmetadata?.LicenseUrl?.value || '', paginaOrigem: i.descriptionurl || '',
    }));
};

/** Devolve { termo, sugestoes[], aviso? } — nunca lança por falha de rede (o cadastro segue sem imagem). */
const buscarImagens = async (nome, { json = buscarJson, termoManual } = {}) => {
    const termo = (termoManual && String(termoManual).trim()) || termoDeBusca(nome);
    if (termo.length < 3) return { termo, sugestoes: [], aviso: 'Nome curto demais para buscar imagens.' };
    const guardado = cache.get(termo);
    if (guardado && Date.now() - guardado.em < CACHE_MS) return { termo, sugestoes: guardado.sugestoes };
    const sugestoes = []; let limite = false; let falhou = 0;
    for (const fonte of [doOpenverse, daWikimedia]) {
        try { sugestoes.push(...await fonte(termo, json)); }
        catch (e) { if (e.limite) limite = true; else falhou++; }
    }
    if (sugestoes.length) cache.set(termo, { em: Date.now(), sugestoes });
    let aviso;
    if (!sugestoes.length) aviso = limite ? 'O serviço de imagens pediu para aguardar (limite de consultas). Tente de novo daqui a pouco.' : falhou >= 2 ? 'Não consegui acessar os serviços de imagens (o servidor está sem internet?).' : 'Nenhuma imagem livre encontrada para este nome. Tente outro termo ou envie uma foto.';
    return { termo, sugestoes, ...(aviso ? { aviso } : {}) };
};

/** Texto de crédito guardado junto da foto (exigido pelas licenças Creative Commons). */
const textoCredito = (s) => [s.autor && `Foto: ${s.autor}`, s.licenca, s.fonte && `via ${s.fonte}`].filter(Boolean).join(' · ').slice(0, 300);

module.exports = { termoDeBusca, buscarImagens, textoCredito, limparCache: () => cache.clear() };
