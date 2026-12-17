// Apenas as constantes de UI permanecem no frontend.
// Os dados iniciais agora são gerenciados pelo 'seeder' no backend.

export const UNITS_OF_MEASURE: string[] = [
    'Unidade',
    'Caixa',
    'Pacote',
    'Rolo',
    'Litro',
    'Quilograma',
    'Metro',
    'Par',
    'Kit',
    'Resma',
    'Galão',
    'Saco',
    'Frasco',
    'Peça',
    'Fardo',
    'Quilo',
    'Grama',
    'Mililitro',
    'Centímetro',
    'Metro quadrado',
    'Dúzia',
    'Bloco',
    'Tubo',
    'Lata',
    'Garrafa',
    'Cartela',
    'Folha',
    'Conjunto',
];

/** Lista de unidades garantindo que a unidade atual do produto apareça (nunca troca sem aviso). */
export const unidadesComAtual = (atual?: string) => (atual && !UNITS_OF_MEASURE.includes(atual) ? [atual, ...UNITS_OF_MEASURE] : UNITS_OF_MEASURE);

// Sugestões de unidade fracionada (retirada parcial de uma embalagem)
export const FRACTION_UNITS: string[] = ['Unidade', 'Folha', 'Metro', 'Centímetro', 'Litro', 'Mililitro', 'Grama', 'Quilo', 'Peça', 'Par', 'Rolo', 'Envelope', 'Saco'];
