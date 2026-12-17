/** Contagens de uma conferência de sala (pura: usada na lista, no detalhe e nos testes). */
const contagens = (inv) => {
    const itens = inv.items || [];
    const esperados = itens.filter((i) => i.expected);
    return {
        esperados: esperados.length,
        encontrados: esperados.filter((i) => i.found).length,
        faltam: esperados.filter((i) => !i.found).length,
        foraDoLugar: itens.filter((i) => !i.expected && i.found).length,
        desconhecidos: (inv.unknown || []).length,
    };
};

/** Extrai o tombamento do que o leitor devolveu: URL da plaqueta (/public/patrimonio/<tag>) ou o próprio número. */
const extrairTombamento = (texto) => {
    const t = String(texto || '').trim();
    if (!t) return '';
    const m = /\/public\/patrimonio\/([^/?#\s]+)/i.exec(t);
    if (m) { try { return decodeURIComponent(m[1]).trim(); } catch { return m[1].trim(); } }
    return t.slice(0, 60);
};

module.exports = { contagens, extrairTombamento };
