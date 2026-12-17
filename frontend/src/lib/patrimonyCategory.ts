/**
 * Categoria do bem patrimonial → ícone e cor.
 * A categoria é a "Classificação contábil" que já vem da planilha (ex.: COMPUTADORES E PERIFÉRICOS);
 * aqui só se decide COMO ela aparece. Reconhece pelo trecho do nome (sem acento e sem caixa),
 * então classificações novas continuam funcionando — caem em "Outros" até ganharem uma regra.
 */
export interface CategoriaVisual {
    key: string;
    label: string;        // nome curto para chips e etiquetas
    color: string;        // cor de destaque (tela)
    svg: string;          // miolo do ícone 24×24 (traço) — vale para tela e impressão
}

const semAcento = (s: string) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

export const CATEGORIAS: CategoriaVisual[] = [
    { key: 'informatica', label: 'Informática', color: '#0284c7', svg: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>' },
    { key: 'audiovisual', label: 'Áudio e vídeo', color: '#7c3aed', svg: '<rect x="6" y="2" width="12" height="20" rx="2"/><circle cx="12" cy="15" r="3"/><circle cx="12" cy="7" r="1"/>' },
    { key: 'climatizacao', label: 'Climatização', color: '#0891b2', svg: '<path d="M12 2v20M4.9 7l14.2 10M4.9 17 19.1 7"/>' },
    { key: 'eletro', label: 'Eletrodomésticos', color: '#e11d48', svg: '<path d="M9 2v6M15 2v6M7 8h10v4a5 5 0 0 1-10 0zM12 17v5"/>' },
    { key: 'moveis', label: 'Móveis', color: '#d97706', svg: '<path d="M3 8h18M5 8v11M19 8v11M5 13h14"/>' },
    { key: 'instrumentos', label: 'Instrumentos musicais', color: '#db2777', svg: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>' },
    { key: 'esporte', label: 'Esporte e lazer', color: '#dc2626', svg: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>' },
    { key: 'acervo', label: 'Livros e acervo', color: '#059669', svg: '<path d="M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-6a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h7z"/>' },
    { key: 'cozinha', label: 'Cozinha e utensílios', color: '#65a30d', svg: '<path d="M6 3v7a2 2 0 0 0 2 2v9M10 3v7M8 3v7M17 3c-2 2-2 6 0 8v10"/>' },
    { key: 'veiculos', label: 'Veículos', color: '#475569', svg: '<path d="M5 16l1.5-5.5A2 2 0 0 1 8.4 9h7.2a2 2 0 0 1 1.9 1.5L19 16M3 16h18v3H3z"/><circle cx="7.5" cy="19.5" r="1"/><circle cx="16.5" cy="19.5" r="1"/>' },
    { key: 'maquinas', label: 'Máquinas e equipamentos', color: '#ea580c', svg: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"/>' },
    { key: 'imoveis', label: 'Imóveis e instalações', color: '#78716c', svg: '<path d="M4 21V9l8-6 8 6v12M9 21v-6h6v6"/>' },
    { key: 'outros', label: 'Outros', color: '#6b7280', svg: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1"/>' },
];

/** Regras na ordem de prioridade: o primeiro trecho encontrado decide. */
const REGRAS: [string, string[]][] = [
    ['informatica', ['COMPUTADOR', 'INFORMATIC', 'PERIFERIC', 'NOTEBOOK', 'IMPRESSORA', 'MONITOR', 'TECLADO', 'TABLET', 'ROTEADOR', 'SWITCH', 'NOBREAK']],
    ['climatizacao', ['AR CONDICIONADO', 'CLIMATIZ', 'VENTILADOR', 'SPLIT', 'BEBEDOURO']],
    ['audiovisual', ['AUDIO', 'VIDEO', 'SOM', 'PROJETOR', 'TELA DE PROJ', 'CAIXA ACUSTICA', 'MICROFONE', 'CAMERA', 'TELEVIS', 'TV']],
    ['instrumentos', ['INSTRUMENTO', 'MUSICA', 'VIOLAO', 'PIANO', 'TECLADO MUSICAL', 'BATERIA']],
    ['eletro', ['ELETRO', 'GELADEIRA', 'FOGAO', 'MICRO-ONDAS', 'FREEZER', 'LIQUIDIFICADOR']],
    ['moveis', ['MOVE', 'MESA', 'CADEIRA', 'ARMARIO', 'ESTANTE', 'MOBILIARIO', 'ARQUIVO', 'BANCADA', 'CARTEIRA ESCOLAR']],
    ['cozinha', ['COZINHA', 'COPA']],   // "Móveis e Utensílios" é classe contábil de móveis: UTENSÍLIO sozinho não decide
    ['esporte', ['ESPORT', 'RECREA', 'LAZER', 'QUADRA', 'BRINQUEDO', 'JUDO', 'TATAME']],
    ['acervo', ['LIVRO', 'ACERVO', 'BIBLIOTECA', 'DIDATIC']],
    ['veiculos', ['VEICULO', 'ONIBUS', 'VAN', 'CARRO']],
    ['maquinas', ['MAQUINA', 'EQUIPAMENTO', 'FERRAMENTA', 'APARELHO']],
    ['imoveis', ['EDIFIC', 'IMOVE', 'PREDIO', 'INSTALAC', 'BENFEITORIA', 'TERRENO']],
];

const porKey = new Map(CATEGORIAS.map((c) => [c.key, c]));

/** Categoria visual de um bem: usa a classificação; se estiver vazia, tenta pelo nome do bem. */
export const categoriaDoBem = (bem: { classification?: string; name?: string } | string | undefined | null): CategoriaVisual => {
    const classificacao = typeof bem === 'string' ? bem : bem?.classification || '';
    const nome = typeof bem === 'string' ? '' : bem?.name || '';
    for (const texto of [classificacao, nome]) {
        const t = ` ${semAcento(texto)} `;
        if (!t.trim()) continue;
        for (const [key, trechos] of REGRAS) {
            if (trechos.some((x) => (x.length <= 3 ? t.includes(` ${x} `) : t.includes(x)))) return porKey.get(key)!;
        }
    }
    return porKey.get('outros')!;
};

/** Ícone como SVG autônomo (etiqueta impressa e HTML puro). */
export const iconeSvg = (c: CategoriaVisual, size = 24, color = 'currentColor') =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${c.svg}</svg>`;
