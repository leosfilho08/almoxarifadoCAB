/**
 * Conferência de lista × estoque — regras puras (sem banco), testáveis.
 * Para cada linha escrita à mão sugere até 4 produtos do sistema com nome parecido; quem confere decide.
 */
const { buscarSemelhantes } = require('./solicitacaoCompra');

/** Texto usado na busca: nome + marca + especificação (ex.: "Saco de lixo Clean + Leve 55x65 cm, preto"). */
const textoDoItem = (it) => [it.name, it.brand, it.spec].filter(Boolean).join(' ');

/** Sugestões de produtos do sistema para uma linha, já no formato do navegador. */
const sugerir = (item, produtos, { limite = 0.4, maximo = 4 } = {}) =>
    buscarSemelhantes(textoDoItem(item), produtos, { limite, maximo }).map(({ produto: p, score }) => ({
        id: String(p._id), name: p.name, description: p.description || '', unit: p.unit || '',
        category: p.category?.name || '', quantity: p.quantity || 0, looseQuantity: p.looseQuantity || 0, score,
    }));

/** Quantas linhas faltam, quantas foram vinculadas etc. */
const progresso = (items) => {
    const c = { total: items.length, Pendente: 0, Vinculado: 0, Novo: 0, Ignorado: 0 };
    for (const i of items) c[i.decision || 'Pendente'] += 1;
    c.feitas = c.total - c.Pendente;
    return c;
};

/** Valida a decisão antes de gravar. Devolve mensagem de erro ou null. */
const validarDecisao = ({ decision, productId }) => {
    if (!['Pendente', 'Vinculado', 'Novo', 'Ignorado'].includes(decision)) return 'Decisão inválida.';
    if (decision === 'Vinculado' && !productId) return 'Escolha o produto do sistema para vincular.';
    return null;
};

module.exports = { textoDoItem, sugerir, progresso, validarDecisao };
