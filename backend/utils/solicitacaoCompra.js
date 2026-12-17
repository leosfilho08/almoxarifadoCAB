/**
 * Solicitação de compra — regras puras (sem banco), testáveis.
 *
 * buscarSemelhantes: compara o que a pessoa digitou (nome + descrição) com o catálogo ativo e devolve
 * os itens que PODEM ser o mesmo, com o que ajuda a decidir: nome, descrição, categoria, foto e saldo.
 * Não decide sozinho: "parecido" não é "igual" (caneta azul × caneta azul ponta fina), por isso quem
 * pede confirma que o item é diferente.
 */
const { preparar, similaridade, normalize } = require('./similar');

const LIMITE_PADRAO = 0.5;      // a partir daqui o item aparece como "possível igual"
const MAXIMO = 6;

/** Texto digitado contido no nome, apelido, descrição ou código de barras do produto. */
const contem = (texto, p) => {
    const t = normalize(texto).trim();
    if (t.length < 3) return false;
    const campos = [p.name, p.description, p.barcode, ...(p.aliases || [])].map((c) => normalize(c));
    return campos.some((c) => c.includes(t));
};

/**
 * @param {string} texto  nome (e, se houver, descrição) digitado
 * @param {Array}  produtos produtos ativos (lean) com name, description, aliases, barcode, category, unit, quantity, photo
 * @returns {Array} até MAXIMO itens, do mais parecido ao menos
 */
const buscarSemelhantes = (texto, produtos, { limite = LIMITE_PADRAO, maximo = MAXIMO } = {}) => {
    const digitado = String(texto || '').trim();
    if (digitado.length < 3) return [];
    const alvo = preparar(digitado);
    const achados = [];
    for (const p of produtos || []) {
        if (p.isActive === false) continue;
        let score = Math.max(
            similaridade(alvo, preparar(p.name)),
            ...(p.aliases || []).map((a) => similaridade(alvo, preparar(a))),
        );
        // contido no nome/apelido/descrição: "grampeador" acha "Grampeador de mesa 26/6"
        if (contem(digitado, p)) score = Math.max(score, 0.75);
        if (score >= limite) achados.push({ produto: p, score: Math.round(score * 100) / 100 });
    }
    return achados.sort((a, b) => b.score - a.score || String(a.produto.name).localeCompare(String(b.produto.name), 'pt-BR')).slice(0, maximo);
};

/** Formato enviado ao navegador: o necessário para o solicitante reconhecer o item. */
const paraCliente = ({ produto: p, score }) => ({
    id: String(p._id), name: p.name, description: p.description || '', category: p.category?.name || p.category || '',
    unit: p.unit || '', barcode: p.barcode || '',
    quantity: p.quantity || 0, looseQuantity: p.looseQuantity || 0, reserved: p.reservedUnits || 0,
    photoUrl: p.photo?.url || '', thumbUrl: p.photo?.thumbUrl || '',
    score, reorderPoint: p.reorderPoint ?? null,
});

const STATUS = ['Pendente', 'Aprovada', 'Comprada', 'Recusada', 'Cancelada'];
/** Transições permitidas (quem gerencia). O solicitante só cancela a própria enquanto Pendente. */
const TRANSICOES = {
    Pendente: ['Aprovada', 'Recusada', 'Cancelada'],
    Aprovada: ['Comprada', 'Recusada', 'Cancelada', 'Pendente'],
    Comprada: [],
    Recusada: ['Pendente'],
    Cancelada: [],
};
const podeIr = (de, para) => (TRANSICOES[de] || []).includes(para);

module.exports = { buscarSemelhantes, paraCliente, podeIr, TRANSICOES, STATUS, LIMITE_PADRAO };
