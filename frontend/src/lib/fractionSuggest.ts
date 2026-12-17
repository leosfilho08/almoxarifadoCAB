/**
 * Sugestões genéricas para a retirada fracionada: dada a unidade de estoque, sugere uma
 * subunidade e quantas cabem em 1 (ex.: Quilo → 1000 Grama). Serve para qualquer produto —
 * folhas de papel, metros de fio, mililitros de líquido, unidades dentro de uma caixa etc.
 */
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const TABELA: Record<string, { fractionUnit: string; unitsPerPack: number }> = {
    quilo: { fractionUnit: 'Grama', unitsPerPack: 1000 },
    quilograma: { fractionUnit: 'Grama', unitsPerPack: 1000 },
    kg: { fractionUnit: 'Grama', unitsPerPack: 1000 },
    litro: { fractionUnit: 'Mililitro', unitsPerPack: 1000 },
    l: { fractionUnit: 'Mililitro', unitsPerPack: 1000 },
    metro: { fractionUnit: 'Centímetro', unitsPerPack: 100 },
    m: { fractionUnit: 'Centímetro', unitsPerPack: 100 },
    resma: { fractionUnit: 'Folha', unitsPerPack: 500 },
    caixa: { fractionUnit: 'Unidade', unitsPerPack: 12 },
    pacote: { fractionUnit: 'Unidade', unitsPerPack: 10 },
    duzia: { fractionUnit: 'Unidade', unitsPerPack: 12 },
    rolo: { fractionUnit: 'Metro', unitsPerPack: 50 },
    bloco: { fractionUnit: 'Folha', unitsPerPack: 50 },
    cartela: { fractionUnit: 'Unidade', unitsPerPack: 10 },
};

export const sugerirFracao = (unidade: string) => TABELA[norm(unidade)] || null;

/** Subunidades mais usadas, para escolher com um toque (o campo continua livre). */
export const SUBUNIDADES = ['Unidade', 'Folha', 'Metro', 'Centímetro', 'Grama', 'Mililitro', 'Peça', 'Par', 'Envelope', 'Saco'];

/** "1 Quilo = 1.000 Grama" */
export const descreverFracao = (unidade: string, fracao: string, porUnidade: number) =>
    `1 ${unidade || 'unidade'} = ${(porUnidade || 0).toLocaleString('pt-BR')} ${fracao || 'partes'}`;
