import { normalize } from './format';

/**
 * Produtos parecidos com um nome digitado — evita cadastrar o mesmo item duas vezes
 * ("ABRAÇADEIRA NYLON 3,6X150" x "Abracadeira de Nylon 3,6 x 150mm").
 *
 * Combina duas medidas simples e rápidas:
 *  - palavras em comum (peso maior em palavras longas e em números/medidas);
 *  - trechos de 3 letras em comum, que pegam abreviações e erros de digitação.
 */
const PALAVRAS_VAZIAS = new Set(['de', 'da', 'do', 'das', 'dos', 'com', 'para', 'por', 'e', 'em', 'a', 'o', 'un', 'und', 'cx', 'pct', 'kg']);

/**
 * Separa o nome em palavras comparáveis. Medidas grudadas viram números soltos
 * ("3,6X150" → "3,6" e "150") e sufixos de unidade são removidos ("150mm" → "150"),
 * porque a nota fiscal escreve a medida de um jeito e o cadastro de outro.
 */
const palavras = (texto: string) =>
    normalize(texto)
        .replace(/(\d)\s*[x×]\s*(\d)/g, '$1 $2')                       // 3,6x150 → 3,6 150
        .replace(/(\d)(mm|cm|m|kg|g|ml|l|un|und|pcs|w|v)\b/g, '$1')      // 150mm → 150
        .replace(/[^a-z0-9,.]+/g, ' ')
        .split(' ')
        .map((p) => p.replace(/[.,]$/, ''))
        .filter((p) => p.length > 1 && !PALAVRAS_VAZIAS.has(p));

const trigramas = (texto: string) => {
    const limpo = normalize(texto).replace(/[^a-z0-9]+/g, '');
    const set = new Set<string>();
    for (let i = 0; i + 3 <= limpo.length; i++) set.add(limpo.slice(i, i + 3));
    return set;
};

const intersecao = <T,>(a: Set<T>, b: Set<T>) => [...a].filter((x) => b.has(x)).length;

/** 0 a 1 — quanto maior, mais parecidos. */
export const similarity = (a: string, b: string): number => {
    if (!a || !b) return 0;
    const na = normalize(a).trim();
    const nb = normalize(b).trim();
    if (na === nb) return 1;

    const setA = new Set(palavras(a)); const setB = new Set(palavras(b));
    const comuns = [...setA].filter((p) => setB.has(p));
    // medidas e palavras longas pesam mais que palavras curtas
    const peso = (p: string) => (/\d/.test(p) ? 2.2 : Math.min(2, p.length / 4));
    const soma = (conjunto: Set<string>) => [...conjunto].reduce((s, p) => s + peso(p), 0) || 1;
    const somaComuns = comuns.reduce((s, p) => s + peso(p), 0);
    // "contido em": o nome mais curto estar inteiro dentro do outro é forte sinal de duplicidade
    // (ex.: "Estopa branca" dentro de "ESTOPA BRANCA LIMPEZA INDUSTRIAL")
    const porPalavras = somaComuns / Math.min(soma(setA), soma(setB));

    const ta = trigramas(a); const tb = trigramas(b);
    const porTrigramas = ta.size && tb.size ? intersecao(ta, tb) / Math.max(ta.size, tb.size) : 0;

    return Math.round(Math.min(1, porPalavras * 0.65 + porTrigramas * 0.35) * 100) / 100;
};

export interface SimilarHit<T> { item: T; score: number; }

/** Lista os mais parecidos acima do limite (padrão 45%). */
export const findSimilar = <T extends { name: string; description?: string }>(
    nome: string, lista: T[], { limite = 0.5, max = 4 } = {}
): SimilarHit<T>[] => {
    if (normalize(nome).trim().length < 4) return [];
    return lista
        .map((item) => ({ item, score: Math.max(similarity(nome, item.name), similarity(nome, `${item.name} ${item.description || ''}`) * 0.95) }))
        .filter((h) => h.score >= limite)
        .sort((a, b) => b.score - a.score)
        .slice(0, max);
};
