const Order = require('../models/Order');
const Product = require('../models/Product');
const createGenericController = require('./genericController');
const toClient = require('../utils/toClient');
const { isFractionable, simulateWithdrawal } = require('../utils/stock');
const { can, PERMISSIONS } = require('../config/permissions');
const { registrarAuditoria } = require('../utils/audit');
const reserva = require('../utils/reservation');

// Populate enxuto: somente os campos que a interface realmente usa (reduz o tamanho da resposta)
const ORDER_POPULATE = [
    { path: 'sectorId', select: 'name isActive' },
    { path: 'createdBy', select: 'name username role phone email' },
    { path: 'authorizedBy', select: 'name username' },
    { path: 'deniedBy', select: 'name username' },
    { path: 'deliveredBy', select: 'name username' },
    { path: 'cancelledBy', select: 'name username' },
    { path: 'items.productId', select: 'name description unit price quantity category isActive fractionUnit unitsPerPack looseQuantity' },
    { path: 'returns.items.productId', select: 'name unit price fractionUnit unitsPerPack' },
    { path: 'returns.registeredBy', select: 'name username' },
];

const orderController = createGenericController(Order, ORDER_POPULATE);
delete orderController.remove;   // pedido não se apaga: cancela-se (ver cancel)

const findPopulated = (id) => Order.findById(id).populate(ORDER_POPULATE).lean().then(toClient);

// Quem pode ver/alterar pedidos de outras pessoas (antes: só 'Admin')
const podeVerTodos = (req) => can(req.user, PERMISSIONS.ORDER_READ_ALL);

/** Junta itens repetidos (mesmo produto e mesma unidade) somando as quantidades. */
const mergeItems = (items) => {
    const map = new Map();
    for (const item of items) {
        const unitType = item.unitType === 'fraction' ? 'fraction' : 'pack';
        const key = `${String(item.productId)}|${unitType}`;
        const qty = Number(item.quantity) || 0;
        if (qty <= 0) continue;
        const cur = map.get(key) || { productId: String(item.productId), unitType, quantity: 0 };
        cur.quantity += qty;
        map.set(key, cur);
    }
    return Array.from(map.values());
};

/** Valida se os produtos existem, estão ativos e se a retirada fracionada é permitida. */
const assertProductsExist = async (items) => {
    const ids = [...new Set(items.map((i) => String(i.productId)))];
    const found = await Product.find({ _id: { $in: ids }, isActive: { $ne: false } }).select('name fractionUnit unitsPerPack').lean();
    if (found.length !== ids.length) {
        const err = new Error('Um ou mais produtos informados não existem ou foram desativados.');
        err.statusCode = 400;
        throw err;
    }
    const byId = new Map(found.map((p) => [String(p._id), p]));
    const invalid = items.filter((i) => i.unitType === 'fraction' && !isFractionable(byId.get(String(i.productId))));
    if (invalid.length) {
        const err = new Error(`Retirada fracionada não configurada para: ${invalid.map((i) => byId.get(String(i.productId)).name).join(', ')}.`);
        err.statusCode = 400;
        throw err;
    }
};

/**
 * GET /orders — Admin vê todos; Operador vê apenas os próprios pedidos.
 * Aceita ?limit=N (padrão: todos) para telas que precisam apenas dos mais recentes.
 * Aceita ?since=<data>: só os pedidos com alguma movimentação desde a data, mais todos os
 * pendentes — a interface carrega assim na abertura e na sincronização, sem baixar o histórico inteiro.
 */
orderController.getAll = async (req, res, next) => {
    try {
        const filter = { isActive: { $ne: false } };
        if (!podeVerTodos(req)) filter.createdBy = req.user.id;
        const since = req.query.since ? new Date(String(req.query.since)) : null;
        if (since && !isNaN(since)) {
            filter.$or = [
                { status: 'Pendente' },
                // material reservado que ainda não saiu aparece na aba "A entregar", mesmo que antigo
                { status: 'Autorizado', stockMode: 'reserva', stockReleasedAt: { $exists: false } },
                { createdAt: { $gte: since } },
                { authorizedAt: { $gte: since } },
                { deniedAt: { $gte: since } },
                { cancelledAt: { $gte: since } },
                { reservationExpiredAt: { $gte: since } },
                { itemsUpdatedAt: { $gte: since } },
                { deliveredAt: { $gte: since } },
                { stockReleasedAt: { $gte: since } },
                { 'receipt.confirmedAt': { $gte: since } },
                { 'returns.returnedAt': { $gte: since } },
            ];
        }

        let query = Order.find(filter).sort({ createdAt: -1 }).populate(ORDER_POPULATE);
        const limit = parseInt(req.query.limit, 10);
        if (limit > 0) query = query.limit(limit);

        const documents = await query.lean();
        res.json(toClient(documents));
    } catch (error) {
        next(error);
    }
};

/** GET /orders/:id — Operador só acessa os próprios pedidos. */
orderController.getById = async (req, res, next) => {
    try {
        const order = await findPopulated(req.params.id);
        if (!order) return res.status(404).json({ message: 'Pedido não encontrado.' });
        if (!podeVerTodos(req) && order.createdBy?.id !== String(req.user.id)) {
            return res.status(403).json({ message: 'Você não tem acesso a este pedido.' });
        }
        res.json(order);
    } catch (error) {
        next(error);
    }
};

/** POST /orders — associa o usuário logado e junta itens duplicados. */
orderController.create = async (req, res, next) => {
    try {
        const items = mergeItems(req.body.items || []);
        if (!items.length) return res.status(400).json({ message: 'O pedido deve conter pelo menos um item.' });
        await assertProductsExist(items);

        const newOrder = await Order.create({
            sectorId: req.body.sectorId,
            comments: (req.body.comments || '').trim(),
            items,
            createdBy: req.user.id,
        });
        res.status(201).json(await findPopulated(newOrder._id));
    } catch (error) {
        next(error);
    }
};

/**
 * PATCH /orders/:id/status — Autoriza / nega um pedido (somente admin).
 * Na autorização, o estoque é validado para TODOS os itens antes de qualquer baixa,
 * e cada baixa é condicional (quantity >= solicitado), com estorno em caso de falha.
 */
orderController.updateStatus = async (req, res, next) => {
    try {
        const { id: orderId } = req.params;
        const { status } = req.body;
        const motivo = String(req.body.reason || '').trim().slice(0, 300);

        const order = await Order.findById(orderId);
        if (!order) return res.status(404).json({ message: 'Pedido não encontrado.' });

        if (order.status !== 'Pendente') {
            return res.status(400).json({ message: `Este pedido já foi processado (status atual: ${order.status}).` });
        }

        if (status === 'Autorizado') {
            // RESERVA: o material fica separado para este pedido; a baixa acontece na entrega.
            try {
                await reserva.reservar(order);
            } catch (e) {
                return res.status(e.statusCode || 400).json({ message: e.message });
            }
        }

        // Atualiza somente os campos do fluxo (evita erro de validação em pedidos
        // antigos que não possuem todos os campos exigidos pelo modelo atual)
        const camposStatus = { status };
        if (status === 'Autorizado') {
            camposStatus.authorizedAt = new Date();
            camposStatus.authorizedBy = req.user.id;
            camposStatus.stockMode = 'reserva';
            // já deixa pronto o link/QR de confirmação de recebimento (sem papel)
            camposStatus.receiptToken = require('../controllers/deliveryController').novoToken();
        } else if (status === 'Negado') {
            camposStatus.deniedAt = new Date();
            camposStatus.deniedBy = req.user.id;
        }
        if (status === 'Negado') {
            camposStatus.deniedAt = new Date();
            if (motivo) camposStatus.denialReason = motivo;
        }
        // Só grava se o pedido AINDA estiver pendente: se duas pessoas autorizarem ao mesmo tempo,
        // a segunda é recusada e a reserva dela é devolvida (evita separar o material duas vezes).
        const gravado = await Order.updateOne({ _id: orderId, status: 'Pendente' }, { $set: camposStatus });
        if (!gravado.matchedCount && !gravado.n) {
            if (status === 'Autorizado') { try { await reserva.liberar(order); } catch { /* melhor esforço */ } }
            return res.status(409).json({ message: 'Este pedido acabou de ser processado por outra pessoa. Atualize a lista.' });
        }
        // Aviso a quem pediu (e-mail automático, se configurado) — não atrasa a resposta
        if (status === 'Autorizado') {
            Order.findById(orderId).populate('createdBy', 'name email phone').populate('sectorId', 'name').populate('items.productId', 'name').lean()
                .then((o) => o && require('../utils/orderNotice').avisarAutorizacaoPorEmail(o)).catch(() => {});
        }
        registrarAuditoria(req, { acao: status === 'Autorizado' ? 'autorizar' : status === 'Negado' ? 'negar' : 'alterar', entidade: 'pedido', entidadeId: orderId, descricao: `Pedido #${String(orderId).slice(-6).toUpperCase()} → ${status}` });
        res.json(await findPopulated(orderId));
    } catch (error) {
        next(error);
    }
};

/** Carrega o pedido e verifica se o usuário pode alterar os itens. */
const loadEditableOrder = async (req, res) => {
    const order = await Order.findById(req.params.id);
    if (!order) {
        res.status(404).json({ message: 'Pedido não encontrado.' });
        return null;
    }
    if (!podeVerTodos(req) && String(order.createdBy) !== String(req.user.id)) {
        res.status(403).json({ message: 'Você só pode alterar os seus próprios pedidos.' });
        return null;
    }
    if (order.status !== 'Pendente') {
        res.status(400).json({ message: 'Apenas pedidos pendentes podem ter os itens alterados.' });
        return null;
    }
    return order;
};

/** PUT /orders/:id/items — substitui a lista de itens (pedido pendente). */
orderController.updateItems = async (req, res, next) => {
    try {
        const order = await loadEditableOrder(req, res);
        if (!order) return;

        const items = mergeItems(req.body.items || []);
        if (!items.length) return res.status(400).json({ message: 'O pedido deve conter pelo menos um item.' });
        await assertProductsExist(items);

        const campos = { items, itemsUpdatedAt: new Date() };
        if (typeof req.body.comments === 'string') campos.comments = req.body.comments.trim();
        await Order.updateOne({ _id: order._id }, { $set: campos });
        res.json(await findPopulated(order._id));
    } catch (error) {
        next(error);
    }
};

/**
 * POST /orders/:id/items — ADICIONA itens a um pedido pendente.
 * Se o produto já estiver no pedido, a quantidade é somada.
 */
orderController.addItems = async (req, res, next) => {
    try {
        const order = await loadEditableOrder(req, res);
        if (!order) return;

        const newItems = mergeItems(req.body.items || []);
        if (!newItems.length) return res.status(400).json({ message: 'Informe ao menos um item para adicionar.' });
        await assertProductsExist(newItems);

        const current = order.items.map((i) => ({ productId: String(i.productId), quantity: i.quantity, unitType: i.unitType || 'pack' }));
        await Order.updateOne({ _id: order._id }, { $set: { items: mergeItems([...current, ...newItems]), itemsUpdatedAt: new Date() } });
        res.json(await findPopulated(order._id));
    } catch (error) {
        next(error);
    }
};


/* ───────────────────────────── DEVOLUÇÕES ─────────────────────────────
 * Todas as quantidades são comparadas em "unidades básicas":
 *   item inteiro (pack)  → quantidade × unidades por embalagem
 *   item fracionado      → quantidade
 * Assim é possível devolver 28 copos de uma caixa com 48 que foi retirada inteira
 * (desde que o produto tenha a retirada fracionada configurada).
 */
const { perPack, consolidarAvulsas } = require('../utils/stock');
const toUnits = (item, product) => (item.unitType === 'fraction' ? item.quantity : item.quantity * perPack(product));

/** Saldo que ainda pode ser devolvido, por produto (em unidades básicas). */
const returnableByProduct = (order, productsById) => {
    const map = new Map();
    for (const it of order.items || []) {
        const id = String(it.productId);
        const p = productsById.get(id);
        map.set(id, (map.get(id) || 0) + toUnits(it, p));
    }
    for (const r of order.returns || []) {
        for (const it of r.items || []) {
            const id = String(it.productId);
            const p = productsById.get(id);
            map.set(id, (map.get(id) || 0) - toUnits(it, p));
        }
    }
    return map;
};

const describeUnits = (units, p) => {
    if (!p) return `${units}`;
    const size = perPack(p);
    if (size <= 1) return `${units} ${p.unit}`;
    const whole = Math.floor(units / size);
    const rest = units % size;
    return [whole ? `${whole} ${p.unit}` : '', rest ? `${rest} ${p.fractionUnit}` : ''].filter(Boolean).join(' + ') || `0 ${p.unit}`;
};

/** POST /orders/:id/returns — registra a devolução e devolve as quantidades ao estoque (admin). */
orderController.addReturn = async (req, res, next) => {
    try {
        const order = await Order.findById(req.params.id).lean();
        if (!order) return res.status(404).json({ message: 'Pedido não encontrado.' });
        if (order.status !== 'Autorizado') {
            return res.status(400).json({ message: 'Só é possível devolver itens de pedidos autorizados (que já saíram do estoque).' });
        }
        if (order.stockMode === 'reserva' && !order.stockReleasedAt) {
            return res.status(400).json({ message: 'Este pedido ainda não foi retirado: o material continua reservado no estoque. Para desistir, cancele o pedido — a reserva é liberada.' });
        }

        const items = mergeItems(req.body.items || []);
        if (!items.length) return res.status(400).json({ message: 'Informe ao menos um item para devolver.' });

        const ids = [...new Set([...order.items.map((i) => String(i.productId)), ...items.map((i) => String(i.productId))])];
        const products = await Product.find({ _id: { $in: ids } }).select('name unit quantity fractionUnit unitsPerPack looseQuantity').lean();
        const byId = new Map(products.map((p) => [String(p._id), p]));
        const available = returnableByProduct(order, byId);

        // Validação: produto pertence ao pedido, unidade permitida e quantidade dentro do saldo
        const requested = new Map();
        for (const it of items) {
            const id = String(it.productId);
            const p = byId.get(id);
            if (!p) return res.status(400).json({ message: 'Produto não encontrado no cadastro.' });
            if (!available.has(id)) return res.status(400).json({ message: `${p.name} não faz parte deste pedido.` });
            if (it.unitType === 'fraction' && !isFractionable(p)) {
                return res.status(400).json({ message: `${p.name} não tem retirada fracionada configurada: devolva em ${p.unit} inteiras ou configure a fração no cadastro do produto.` });
            }
            requested.set(id, (requested.get(id) || 0) + toUnits(it, p));
        }
        for (const [id, units] of requested) {
            const saldo = available.get(id) || 0;
            if (units > saldo) {
                const p = byId.get(id);
                return res.status(400).json({ message: `${p.name}: devolução maior que o retirado. Máximo para devolver: ${describeUnits(Math.max(0, saldo), p)}.` });
            }
        }

        // 1) Registra a devolução com verificação otimista (evita duas devoluções simultâneas do mesmo saldo)
        const currentCount = (order.returns || []).length;
        const entry = { _id: new (require('mongoose').Types.ObjectId)(), items, reason: (req.body.reason || '').trim(), returnedAt: new Date(), registeredBy: req.user.id };
        const pushed = await Order.updateOne(
            { _id: order._id, $or: [{ returns: { $size: currentCount } }, ...(currentCount === 0 ? [{ returns: { $exists: false } }] : [])] },
            { $push: { returns: entry } }
        );
        if (pushed.modifiedCount !== 1) {
            return res.status(409).json({ message: 'O pedido foi alterado por outra pessoa. Atualize a tela e tente novamente.' });
        }

        // 2) Devolve ao estoque: inteiros voltam como embalagens fechadas; frações, como unidades avulsas
        await Product.bulkWrite(items.map((it) => ({
            updateOne: {
                filter: { _id: it.productId },
                update: { $inc: it.unitType === 'fraction' ? { looseQuantity: it.quantity } : { quantity: it.quantity } },
            },
        })));

        // 3) Embalagem inteira devolvida em frações volta a contar como embalagem fechada (o total de unidades não muda)
        const fracionados = [...new Set(items.filter((it) => it.unitType === 'fraction').map((it) => String(it.productId)))];
        if (fracionados.length) {
            const atuais = await Product.find({ _id: { $in: fracionados } }).select('quantity fractionUnit unitsPerPack looseQuantity').lean();
            for (const p of atuais) {
                const novo = consolidarAvulsas(p);
                if (!novo) continue;
                // Só grava se ninguém mexeu no estoque nesse meio tempo; se mexeram, a próxima devolução consolida
                await Product.updateOne({ _id: p._id, quantity: p.quantity, looseQuantity: p.looseQuantity }, { $set: novo });
            }
        }

        registrarAuditoria(req, { acao: 'devolucao', entidade: 'pedido', entidadeId: order._id, descricao: `Devolução no pedido #${order.number || String(order._id).slice(-6).toUpperCase()} (${items.length} item(ns))${entry.reason ? `: ${entry.reason}` : ''}` });
        res.status(201).json(await findPopulated(order._id));
    } catch (error) {
        next(error);
    }
};

/** DELETE /orders/:id/returns/:returnId — estorna uma devolução lançada por engano (admin). */
orderController.removeReturn = async (req, res, next) => {
    try {
        const order = await Order.findById(req.params.id).lean();
        if (!order) return res.status(404).json({ message: 'Pedido não encontrado.' });
        const ret = (order.returns || []).find((r) => String(r._id) === String(req.params.returnId));
        if (!ret) return res.status(404).json({ message: 'Devolução não encontrada.' });

        // Retira novamente do estoque (mesma regra da autorização: avulsas primeiro)
        const byProduct = new Map();
        for (const it of ret.items) {
            const id = String(it.productId);
            if (!byProduct.has(id)) byProduct.set(id, []);
            byProduct.get(id).push({ quantity: it.quantity, unitType: it.unitType || 'pack' });
        }
        const products = await Product.find({ _id: { $in: [...byProduct.keys()] } }).select('name unit quantity fractionUnit unitsPerPack looseQuantity').lean();
        const plan = [];
        for (const p of products) {
            const sim = simulateWithdrawal(p, byProduct.get(String(p._id)));
            if (!sim.ok) return res.status(400).json({ message: `Não é possível estornar: o item já foi usado em outro pedido (${sim.reason}).` });
            plan.push({ p, next: sim });
        }
        const applied = [];
        for (const { p, next } of plan) {
            const loose = p.looseQuantity || 0;
            const r = await Product.updateOne(
                { _id: p._id, quantity: p.quantity, looseQuantity: loose === 0 ? { $in: [0, null] } : loose },
                { $set: { quantity: next.quantity, looseQuantity: next.looseQuantity } }
            );
            if (r.modifiedCount !== 1 && !(p.quantity === next.quantity && loose === next.looseQuantity)) {
                await Promise.all(applied.map((a) => Product.updateOne({ _id: a._id }, { $set: { quantity: a.quantity, looseQuantity: a.looseQuantity || 0 } })));
                return res.status(409).json({ message: 'O estoque mudou durante a operação. Atualize a tela e tente novamente.' });
            }
            applied.push(p);
        }
        // Remove o registro regravando a lista (compatível com qualquer versão do MongoDB)
        const remaining = (order.returns || []).filter((r) => String(r._id) !== String(ret._id));
        await Order.updateOne({ _id: order._id }, { $set: { returns: remaining } });
        registrarAuditoria(req, { acao: 'estornar_devolucao', entidade: 'pedido', entidadeId: order._id, descricao: `Estornou devolução do pedido #${order.number || String(order._id).slice(-6).toUpperCase()}` });
        res.json(await findPopulated(order._id));
    } catch (error) {
        next(error);
    }
};

/**
 * POST /orders/:id/cancel — cancela o pedido SEM apagar: o registro continua no histórico com quem
 * cancelou, quando e por quê.
 *   Pendente                → o próprio solicitante, quem aprova ou o administrador.
 *   Autorizado e não retirado → quem aprova ou o administrador; a reserva volta a ficar disponível.
 *   Já retirado             → não se cancela: registra-se a devolução.
 */
orderController.cancel = async (req, res, next) => {
    try {
        const motivo = String(req.body?.reason || '').trim().slice(0, 300);
        if (motivo.length < 3) return res.status(400).json({ message: 'Informe o motivo do cancelamento.' });

        const order = await Order.findById(req.params.id);
        if (!order) return res.status(404).json({ message: 'Pedido não encontrado.' });

        const gestor = can(req.user, PERMISSIONS.ORDER_APPROVE) || can(req.user, PERMISSIONS.ORDER_DELETE);
        const dono = String(order.createdBy || '') === String(req.user.id);
        if (!gestor && !(dono && order.status === 'Pendente')) {
            return res.status(403).json({
                message: dono ? 'Este pedido já foi decidido. Peça o cancelamento a quem aprova os pedidos.' : 'Você só pode cancelar os seus próprios pedidos.',
            });
        }
        if (order.status !== 'Pendente' && order.status !== 'Autorizado') {
            return res.status(400).json({ message: `Este pedido não pode ser cancelado (situação atual: ${order.status}).` });
        }
        const reservado = order.status === 'Autorizado';
        if (reservado && (order.stockMode !== 'reserva' || order.stockReleasedAt || order.deliveredAt)) {
            return res.status(400).json({ message: 'O material deste pedido já saiu do estoque. Em vez de cancelar, registre a devolução.' });
        }

        // Condicional: se alguém entregar ou decidir o pedido neste instante, o cancelamento é recusado
        const filtro = { _id: order._id, status: order.status };
        if (reservado) filtro.stockReleasedAt = null;
        const gravado = await Order.updateOne(filtro, { $set: { status: 'Cancelado', cancelledAt: new Date(), cancelledBy: req.user.id, cancelReason: motivo } });
        if (!gravado.matchedCount && !gravado.n) {
            return res.status(409).json({ message: 'Este pedido acabou de ser alterado por outra pessoa. Atualize a lista.' });
        }
        if (reservado) await reserva.liberar(order);

        registrarAuditoria(req, { acao: 'cancelar', entidade: 'pedido', entidadeId: order._id, descricao: `Cancelou o pedido #${order.number || String(order._id).slice(-6).toUpperCase()} (estava ${order.status}): ${motivo}` });
        res.json(await findPopulated(order._id));
    } catch (error) {
        next(error);
    }
};

module.exports = orderController;
