/**
 * Entrega e recebimento SEM PAPEL.
 *
 * Antes: imprimia-se o comprovante e alguém corria atrás da assinatura.
 * Agora:
 *   1. O almoxarife marca a entrega (gera um link/QR de confirmação).
 *   2. Quem recebeu confirma — lendo o QR no próprio celular, assinando na tela
 *      do balcão, ou pelo link enviado (WhatsApp/e-mail).
 *   3. Fica registrado quem pediu, quem autorizou, quem entregou e quem recebeu,
 *      com data, hora, IP e dispositivo. É a trilha que a assinatura em papel dava.
 */
const crypto = require('crypto');
const Order = require('../models/Order');
const toClient = require('../utils/toClient');

const novoToken = () => crypto.randomBytes(9).toString('base64url');

const ORDER_POPULATE = [
    { path: 'sectorId', select: 'name' },
    { path: 'createdBy', select: 'name username' },
    { path: 'authorizedBy', select: 'name username' },
    { path: 'deliveredBy', select: 'name username' },
    { path: 'items.productId', select: 'name unit fractionUnit unitsPerPack' },
];

const recibo = (order) => ({
    id: String(order._id),
    protocol: order.number ? String(order.number) : String(order._id).slice(-6).toUpperCase(),
    sectorName: order.sectorId?.name || '-',
    requesterName: order.createdBy?.name || order.requesterName || '-',
    authorizedAt: order.authorizedAt,
    authorizedByName: order.authorizedBy?.name || '',
    deliveredAt: order.deliveredAt,
    deliveredByName: order.deliveredBy?.name || '',
    items: (order.items || []).map((i) => ({
        name: i.productId?.name || 'Produto removido',
        quantity: i.quantity,
        unit: (i.unitType === 'fraction' ? i.productId?.fractionUnit : i.productId?.unit) || 'un',
    })),
    receipt: order.receipt?.confirmedAt ? {
        confirmedAt: order.receipt.confirmedAt,
        confirmedByName: order.receipt.confirmedByName,
        method: order.receipt.method,
    } : null,
});

/** POST /orders/:id/deliver — marca a entrega e devolve o link/QR de confirmação. */
exports.markDelivered = async (req, res, next) => {
    try {
        const order = await Order.findById(req.params.id);
        if (!order) return res.status(404).json({ message: 'Pedido não encontrado.' });
        if (order.status !== 'Autorizado') {
            return res.status(400).json({ message: 'Só é possível entregar pedidos autorizados.' });
        }
        if (!order.receiptToken) order.receiptToken = novoToken();
        if (!order.deliveredAt) {
            order.deliveredAt = new Date();
            order.deliveredBy = req.user.id;
        }
        await order.save({ validateBeforeSave: false });

        const populado = await Order.findById(order._id).populate(ORDER_POPULATE).lean();
        res.json({ order: toClient(populado), receiptToken: order.receiptToken, receiptPath: `/receber/${order.receiptToken}` });
    } catch (error) {
        next(error);
    }
};

/**
 * POST /orders/:id/receipt — recebimento registrado pelo próprio balcão
 * (assinatura na tela do tablet), feito pelo almoxarife junto com quem retira.
 */
exports.confirmAtCounter = async (req, res, next) => {
    try {
        const nome = String(req.body?.confirmedByName || '').trim();
        if (nome.length < 3) return res.status(400).json({ message: 'Informe o nome de quem está recebendo.' });

        const order = await Order.findById(req.params.id);
        if (!order) return res.status(404).json({ message: 'Pedido não encontrado.' });
        if (order.status !== 'Autorizado') return res.status(400).json({ message: 'Pedido não está autorizado.' });
        if (order.receipt?.confirmedAt) return res.status(400).json({ message: 'Este pedido já teve o recebimento confirmado.' });

        if (!order.deliveredAt) { order.deliveredAt = new Date(); order.deliveredBy = req.user.id; }
        order.receipt = {
            confirmedAt: new Date(),
            confirmedByName: nome,
            method: req.body?.signature ? 'assinatura' : 'balcao',
            signature: String(req.body?.signature || '').slice(0, 200000),
            ip: req.ip,
            userAgent: String(req.headers['user-agent'] || '').slice(0, 200),
        };
        await order.save({ validateBeforeSave: false });

        const populado = await Order.findById(order._id).populate(ORDER_POPULATE).lean();
        res.json(toClient(populado));
    } catch (error) {
        next(error);
    }
};

/** GET /public/receipt/:token — recibo digital (aberto pelo QR, sem login). */
exports.getPublicReceipt = async (req, res, next) => {
    try {
        const order = await Order.findOne({ receiptToken: String(req.params.token || '').trim() }).populate(ORDER_POPULATE).lean();
        if (!order) return res.status(404).json({ message: 'Recibo não encontrado ou já expirado.' });
        res.json(recibo(order));
    } catch (error) {
        next(error);
    }
};

/** POST /public/receipt/:token — o solicitante confirma no próprio celular. */
exports.confirmPublicReceipt = async (req, res, next) => {
    try {
        const nome = String(req.body?.confirmedByName || '').trim();
        if (nome.length < 3) return res.status(400).json({ message: 'Escreva o seu nome para confirmar o recebimento.' });

        const order = await Order.findOne({ receiptToken: String(req.params.token || '').trim() });
        if (!order) return res.status(404).json({ message: 'Recibo não encontrado.' });
        if (order.receipt?.confirmedAt) {
            return res.status(400).json({ message: `Este recebimento já foi confirmado por ${order.receipt.confirmedByName}.` });
        }
        order.receipt = {
            confirmedAt: new Date(),
            confirmedByName: nome,
            method: 'qr',
            signature: String(req.body?.signature || '').slice(0, 200000),
            ip: req.ip,
            userAgent: String(req.headers['user-agent'] || '').slice(0, 200),
        };
        if (!order.deliveredAt) order.deliveredAt = new Date();
        await order.save({ validateBeforeSave: false });

        const populado = await Order.findById(order._id).populate(ORDER_POPULATE).lean();
        res.json({ message: 'Recebimento confirmado. Obrigado!', receipt: recibo(populado) });
    } catch (error) {
        next(error);
    }
};

module.exports.novoToken = novoToken;
