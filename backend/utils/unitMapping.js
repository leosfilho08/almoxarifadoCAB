/**
 * Unidade comercial da nota fiscal → unidade do sistema (+ fração sugerida).
 *
 * A NF-e usa siglas livres (KG, LT, M, CX...). Esta tabela traduz para a unidade
 * usada no estoque e sugere a fração quando o produto é vendido por peso, volume
 * ou metragem — é o que permite comprar 339 g de um produto medido em quilos.
 */
const MAPA = {
    KG: { unit: 'Quilo', fractionUnit: 'Grama', unitsPerPack: 1000 },
    KGS: { unit: 'Quilo', fractionUnit: 'Grama', unitsPerPack: 1000 },
    QUILO: { unit: 'Quilo', fractionUnit: 'Grama', unitsPerPack: 1000 },
    G: { unit: 'Grama' },
    GR: { unit: 'Grama' },
    L: { unit: 'Litro', fractionUnit: 'Mililitro', unitsPerPack: 1000 },
    LT: { unit: 'Litro', fractionUnit: 'Mililitro', unitsPerPack: 1000 },
    LTS: { unit: 'Litro', fractionUnit: 'Mililitro', unitsPerPack: 1000 },
    LITRO: { unit: 'Litro', fractionUnit: 'Mililitro', unitsPerPack: 1000 },
    ML: { unit: 'Mililitro' },
    M: { unit: 'Metro', fractionUnit: 'Centímetro', unitsPerPack: 100 },
    MT: { unit: 'Metro', fractionUnit: 'Centímetro', unitsPerPack: 100 },
    METRO: { unit: 'Metro', fractionUnit: 'Centímetro', unitsPerPack: 100 },
    M2: { unit: 'Metro quadrado' },
    CM: { unit: 'Centímetro' },
    CX: { unit: 'Caixa' },
    CAIXA: { unit: 'Caixa' },
    PCT: { unit: 'Pacote' },
    PC: { unit: 'Pacote' },
    PACOTE: { unit: 'Pacote' },
    FD: { unit: 'Fardo' },
    FARDO: { unit: 'Fardo' },
    RL: { unit: 'Rolo' },
    ROLO: { unit: 'Rolo' },
    RESMA: { unit: 'Resma', fractionUnit: 'Folha', unitsPerPack: 500 },
    RM: { unit: 'Resma', fractionUnit: 'Folha', unitsPerPack: 500 },
    DZ: { unit: 'Dúzia', fractionUnit: 'Unidade', unitsPerPack: 12 },
    DUZIA: { unit: 'Dúzia', fractionUnit: 'Unidade', unitsPerPack: 12 },
    PAR: { unit: 'Par' },
    PÇ: { unit: 'Peça' },
    PECA: { unit: 'Peça' },
    KIT: { unit: 'Kit' },
    FR: { unit: 'Frasco' },
    FRASCO: { unit: 'Frasco' },
    GL: { unit: 'Galão' },
    GALAO: { unit: 'Galão' },
    SC: { unit: 'Saco' },
    SACO: { unit: 'Saco' },
    BL: { unit: 'Bloco' },
    TB: { unit: 'Tubo' },
    UN: { unit: 'Unidade' },
    UND: { unit: 'Unidade' },
    UNID: { unit: 'Unidade' },
    UNIDADE: { unit: 'Unidade' },
    PCS: { unit: 'Unidade' },
};

/** Traduz a sigla da nota. Sempre devolve uma unidade válida. */
const mapUnit = (sigla) => {
    const chave = String(sigla || '').trim().toUpperCase().replace(/\./g, '');
    const achado = MAPA[chave] || MAPA[chave.replace(/S$/, '')];
    if (achado) return { ...achado, source: 'nota', original: sigla };
    return { unit: String(sigla || 'Unidade').trim() || 'Unidade', source: 'original', original: sigla };
};

module.exports = { mapUnit, MAPA };
