const express = require('express');
const Product = require('../models/Product');
const Order = require('../models/Order');
const Patrimony = require('../models/Patrimony');
const PatrimonyMovement = require('../models/PatrimonyMovement');

const router = express.Router();
const { getPublicUrl, listLanAddresses } = require('../utils/network');
const publicRequest = require('../controllers/publicRequestController');

/**
 * GET /public/saude — teste de conexão. Abra no navegador do celular:
 * http://IP-DO-SERVIDOR:4000/api/public/saude — se aparecer "ok", a rede está funcionando.
 */
router.get('/saude', (req, res) => {
    res.json({
        ok: true,
        sistema: 'GAP - Colégio Americano Batista',
        horario: new Date().toISOString(),
        seuEndereco: req.ip,
        bancoConectado: require('mongoose').connection.readyState === 1,
    });
});

// Recibo digital: confirmação de recebimento pelo celular de quem retirou (sem login)
const delivery = require('../controllers/deliveryController');
router.get('/receipt/:token', delivery.getPublicReceipt);
router.post('/receipt/:token', delivery.confirmPublicReceipt);

// Pedido de material pelo QR Code do setor (sem login)
router.get('/request/:token', publicRequest.getCatalog);
router.post('/request/:token', publicRequest.createRequest);

/**
 * GET /public/config — endereço que os outros equipamentos usam para acessar o sistema.
 * A tela de etiquetas usa este endereço nos QR Codes (nunca "localhost").
 */
router.get('/config', (req, res) => {
    const { url, source } = getPublicUrl();
    const seguro = !!(process.env.HTTPS_CERT && process.env.HTTPS_KEY);
    const port = seguro ? Number(process.env.HTTPS_PORT) || 443 : Number(process.env.PORT) || 4000;
    const esquema = seguro ? 'https' : 'http';
    const padrao = seguro ? 443 : 80;
    res.json({
        publicUrl: url,
        source, // 'env' = definido no .env | 'auto' = detectado | 'none'
        candidates: listLanAddresses().map((a) => ({ interface: a.interface, url: `${esquema}://${a.address}${port === padrao ? '' : `:${port}`}` })),
    });
});

/**
 * GET /public/patrimony/:tag — ficha pública de um bem patrimonial (QR Code da plaqueta).
 * Aceita o número de tombamento (etiqueta) ou o id interno.
 * Não expõe valores financeiros: a plaqueta pode ser lida por qualquer pessoa.
 */
router.get('/patrimony/:tag', async (req, res, next) => {
    try {
        const raw = decodeURIComponent(String(req.params.tag || '')).trim();
        if (!raw) return res.status(404).json({ message: 'Etiqueta inválida.' });

        const escaped = raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const filter = /^[a-f0-9]{24}$/i.test(raw)
            ? { $or: [{ _id: raw }, { tagNumber: raw }] }
            : { tagNumber: new RegExp(`^${escaped}$`, 'i') };

        const bem = await Patrimony.findOne(filter)
            .populate('sector', 'name')
            .populate('location', 'name')
            .populate('responsible', 'name email phone')
            .lean();

        if (!bem) return res.status(404).json({ message: 'Bem patrimonial não encontrado.' });

        // Últimas movimentações autorizadas (histórico simples do bem)
        const movimentacoes = await PatrimonyMovement.find({ patrimonyId: bem._id })
            .sort({ createdAt: -1 }).limit(5)
            .populate('originSector', 'name').populate('destinationSector', 'name').lean();

        res.json({
            patrimony: {
                id: String(bem._id),
                tagNumber: bem.tagNumber,
                name: bem.name,
                description: bem.description,
                classification: bem.classification || '',
                status: bem.status,
                quantity: bem.quantity,
                acquisitionDate: bem.acquisitionDate,
                invoiceNumber: bem.invoiceNumber || '',
                sectorName: bem.sector?.name || 'Não informado',
                locationName: bem.location?.name || 'Não informado',
                responsibleName: bem.responsible?.name || 'Não informado',
                notes: bem.notes || '',
            },
            movements: movimentacoes.map((m) => ({
                id: String(m._id),
                status: m.status,
                createdAt: m.createdAt,
                from: m.originSector?.name || '-',
                to: m.destinationSector?.name || '-',
                reason: m.reason || '',
            })),
        });
    } catch (error) {
        next(error);
    }
});

/**
 * Rota pública para visualizar detalhes da etiqueta.
 * Lê o productId da URL e um possível orderId da query string.
 */
router.get('/label/:productId', async (req, res, next) => {
    try {
        const { productId } = req.params;
        const { orderId } = req.query;

        // Buscar Produto (populando a categoria para mostrar o nome)
        if (!/^[a-f0-9]{24}$/i.test(productId)) {
            return res.status(404).json({ message: 'Etiqueta inválida.' });
        }
        const product = await Product.findById(productId).populate('category', 'name');
        
        if (!product) {
            return res.status(404).json({ message: 'Produto não encontrado.' });
        }

        let orderInfo = null;

        // Se houver um Order ID, buscar informações do Pedido
        if (orderId && /^[a-f0-9]{24}$/i.test(String(orderId))) {
            const order = await Order.findById(orderId)
                .populate('sectorId', 'name');

            if (order) {
                // Encontrar o item específico no pedido para mostrar a quantidade autorizada, se necessário
                const orderItem = order.items.find(item => item.productId.toString() === productId);

                orderInfo = {
                    id: order._id,
                    sectorName: order.sectorId ? order.sectorId.name : 'N/A',
                    status: order.status,
                    createdAt: order.createdAt,
                    quantityInOrder: orderItem ? orderItem.quantity : null,
                    unitTypeInOrder: orderItem ? orderItem.unitType || 'pack' : null,
                    comments: order.comments
                };
            }
        }

        res.json({
            product: {
                id: product._id,
                name: product.name,
                description: product.description,
                categoryName: product.category ? product.category.name : 'Sem Categoria',
                price: product.price,
                unit: product.unit,
                fractionUnit: product.fractionUnit || '',
                unitsPerPack: product.unitsPerPack || 1,
                // Saldo em estoque (a etiqueta de prateleira é lida na frente do material)
                quantity: product.quantity || 0,
                looseQuantity: product.looseQuantity || 0,
                totalInFractions: require('../utils/stock').totalUnits(product),
                inStock: (product.quantity || 0) > 0 || (product.looseQuantity || 0) > 0,
                photoUrl: product.photo?.url || '',
            },
            order: orderInfo
        });

    } catch (error) {
        next(error);
    }
});

/**
 * GET /public/patrimony/:key — dados PÚBLICOS de um bem patrimonial (QR Code da plaqueta).
 * :key pode ser o ID do bem ou o número da etiqueta (tombamento).
 * Não expõe valor, e-mail ou telefone: a página abre sem login para qualquer aparelho da rede.
 */
router.get('/patrimony/:key', async (req, res, next) => {
    try {
        const Patrimony = require('../models/Patrimony');
        const PatrimonyMovement = require('../models/PatrimonyMovement');
        const key = String(req.params.key || '').trim();
        const populate = [
            { path: 'sector', select: 'name' },
            { path: 'location', select: 'name' },
            { path: 'responsible', select: 'name' },
        ];
        let bem = null;
        if (/^[a-f0-9]{24}$/i.test(key)) bem = await Patrimony.findById(key).populate(populate).lean();
        if (!bem) bem = await Patrimony.findOne({ tagNumber: key }).populate(populate).lean();
        if (!bem) return res.status(404).json({ message: 'Bem patrimonial não encontrado. A etiqueta pode ter sido substituída.' });

        const movimentos = await PatrimonyMovement.find({ patrimonyId: bem._id, status: 'Autorizado' })
            .sort({ createdAt: -1 }).limit(5)
            .populate([{ path: 'originSector', select: 'name' }, { path: 'destinationSector', select: 'name' }])
            .lean();

        res.json({
            patrimony: {
                id: String(bem._id),
                tagNumber: bem.tagNumber,
                name: bem.name,
                description: bem.description && bem.description !== bem.name ? bem.description : '',
                status: bem.status,
                quantity: bem.quantity || 1,
                classification: bem.classification || '',
                invoiceNumber: bem.invoiceNumber || '',
                acquisitionDate: bem.acquisitionDate || null,
                sectorName: bem.sector ? bem.sector.name : '',
                locationName: bem.location ? bem.location.name : '',
                responsibleName: bem.responsible ? bem.responsible.name : '',
                notes: bem.status === 'Baixado' ? (bem.notes || '') : '',
                updatedAt: bem.updatedAt || null,
            },
            movements: movimentos.map((m) => ({
                date: m.createdAt,
                from: m.originSector ? m.originSector.name : '',
                to: m.destinationSector ? m.destinationSector.name : '',
                reason: m.reason || '',
            })),
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;
