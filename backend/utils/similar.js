/**
 * Semelhança entre nomes de produtos (mesma regra do aviso exibido no cadastro).
 * Usada para encontrar duplicados em todo o catálogo.
 */
const normalize = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const VAZIAS = new Set(['de', 'da', 'do', 'das', 'dos', 'com', 'para', 'por', 'e', 'em', 'a', 'o', 'un', 'und', 'cx', 'pct', 'kg']);

const palavras = (texto) => normalize(texto)
    .replace(/(\d)\s*[x×]\s*(\d)/g, '$1 $2')
    .replace(/(\d)(mm|cm|m|kg|g|ml|l|un|und|pcs|w|v)\b/g, '$1')
    .replace(/[^a-z0-9,.]+/g, ' ').split(' ')
    .map((p) => p.replace(/[.,]$/, '')).filter((p) => p.length > 1 && !VAZIAS.has(p));

const trigramas = (texto) => {
    const l = normalize(texto).replace(/[^a-z0-9]+/g, '');
    const s = new Set(); for (let i = 0; i + 3 <= l.length; i++) s.add(l.slice(i, i + 3)); return s;
};

const peso = (p) => (/\d/.test(p) ? 2.2 : Math.min(2, p.length / 4));

/** Pré-processa um nome (para comparar milhares de produtos rapidamente). */
const preparar = (nome) => { const ps = new Set(palavras(nome)); return { chave: normalize(nome).replace(/[^a-z0-9]+/g, ''), ps, soma: [...ps].reduce((s, p) => s + peso(p), 0) || 1, tri: trigramas(nome) }; };

const similaridade = (a, b) => {
    if (a.chave && a.chave === b.chave) return 1;
    let comuns = 0; for (const p of a.ps) if (b.ps.has(p)) comuns += peso(p);
    const porPalavras = comuns / Math.min(a.soma, b.soma);
    let inter = 0; for (const t of a.tri) if (b.tri.has(t)) inter++;
    const porTri = a.tri.size && b.tri.size ? inter / Math.max(a.tri.size, b.tri.size) : 0;
    return Math.round(Math.min(1, porPalavras * 0.65 + porTri * 0.35) * 100) / 100;
};

module.exports = { normalize, preparar, similaridade, palavras };
