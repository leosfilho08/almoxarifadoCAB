/**
 * Pedidos ligados a um produto, para a tela de Histórico do produto:
 *  - material: pedidos dos setores (retirada no almoxarifado) que incluem o produto;
 *  - compra: pedidos de compra a fornecedores que incluem o produto;
 *  - solicitacoes: solicitações de compra feitas para este produto.
 * A montagem é pura (recebe documentos já lidos) para poder ser testada sem MongoDB.
 */
const id = (v) => String(v && v._id ? v._id : v || '');
const nome = (v) => (v && typeof v === 'object' ? (v.tradeName || v.name || v.username || '') : '');
const protocolo = (o) => (o.number ? String(o.number) : id(o._id).slice(-6).toUpperCase());

/** Situação do pedido de material em uma palavra (a mais avançada que já aconteceu). */
const situacaoMaterial = (o) => {
    if (o.status === 'Negado') return 'Negado';
    if (o.status === 'Cancelado') return 'Cancelado';
    if (o.receipt && o.receipt.confirmedAt) return 'Recebido';
    if (o.deliveredAt) return 'Entregue';
    if (o.status === 'Autorizado') return 'Autorizado';
    return 'Pendente';
};

const montarMaterial = (produtoId, pedidos) => pedidos.map((o) => {
    const meus = (o.items || []).filter((i) => id(i.productId) === produtoId);
    const devolvidos = (o.returns || []).flatMap((r) => r.items || []).filter((i) => id(i.productId) === produtoId);
    const soma = (lista, tipo) => lista.filter((i) => (i.unitType || 'pack') === tipo).reduce((s, i) => s + (Number(i.quantity) || 0), 0);
    return {
        id: id(o._id), protocolo: protocolo(o), data: o.createdAt, situacao: situacaoMaterial(o),
        setor: nome(o.sectorId), solicitante: o.requesterName || nome(o.createdBy) || '',
        origem: o.origin === 'qr' ? 'QR do setor' : 'Sistema',
        quantidade: soma(meus, 'pack'), quantidadeFracionada: soma(meus, 'fraction'),
        devolvida: soma(devolvidos, 'pack'), devolvidaFracionada: soma(devolvidos, 'fraction'),
    };
});

const montarCompra = (produtoId, pedidos) => pedidos.map((p) => {
    const item = (p.items || []).find((i) => id(i.productId) === produtoId) || {};
    return {
        id: id(p._id), numero: p.number, data: p.createdAt, situacao: p.status, fornecedor: nome(p.supplierId),
        quantidade: Number(item.quantity) || 0, preco: Number(item.price) || 0, recebido: Number(item.receivedQuantity) || 0,
    };
});

const montarSolicitacoes = (solicitacoes) => solicitacoes.map((s) => ({
    id: id(s._id), numero: s.number, data: s.createdAt, situacao: s.status, urgencia: s.urgency,
    quantidade: Number(s.quantity) || 0, unidade: s.unit || 'un', setor: nome(s.sectorId), solicitante: nome(s.requestedBy),
}));

module.exports = { montarMaterial, montarCompra, montarSolicitacoes, situacaoMaterial, LIMITE: 100 };
