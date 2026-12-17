const express = require('express');
const Product = require('../models/Product');
const Order = require('../models/Order');
const Patrimony = require('../models/Patrimony');
const PatrimonyMovement = require('../models/PatrimonyMovement');
const StorageLocation = require('../models/StorageLocation');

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

        // Linha do tempo pública: só o que interessa a quem lê a plaqueta (onde esteve, situação, conferência) — sem nomes de pessoas, custos ou defeitos
        const PatrimonyEvent = require('../models/PatrimonyEvent');
        const eventos = await PatrimonyEvent.find({ patrimonyId: bem._id, type: { $in: ['cadastro', 'localizacao', 'movimentacao', 'situacao', 'baixa', 'inventario'] } })
            .sort({ createdAt: -1 }).limit(8).lean();

        res.json({
            history: eventos.map((e) => ({ type: e.type, description: String(e.description).split(' — motivo:')[0], at: e.createdAt })),
            patrimony: {
                photoUrl: bem.photo?.url || '',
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
        const localDoProduto = product && product.storageLocation ? await StorageLocation.findById(product.storageLocation).select('name kind').lean() : null;
        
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
                details: product.details || '',
                aliases: product.aliases || [],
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
                storageLocation: localDoProduto ? { id: String(localDoProduto._id), name: localDoProduto.name, kind: localDoProduto.kind } : null,
            },
            order: orderInfo
        });

    } catch (error) {
        next(error);
    }
});

/**
 * GET /public/storage/:id — conteúdo de um armário/prateleira (QR Code da etiqueta do local).
 * O QR guarda só o id do local; o que aparece é sempre o que está cadastrado agora.
 * Sem login e sem valores financeiros.
 */
router.get('/storage/:id', async (req, res, next) => {
    try {
        const { id } = req.params;
        if (!/^[a-f0-9]{24}$/i.test(id)) return res.status(404).json({ message: 'Etiqueta inválida.' });
        const local = await StorageLocation.findById(id).lean();
        if (!local) return res.status(404).json({ message: 'Local não encontrado. A etiqueta pode ser de um local que foi excluído.' });
        const itens = await Product.find({ storageLocation: local._id, isActive: { $ne: false } })
            .sort({ name: 1 }).populate('category', 'name').lean();
        const stock = require('../utils/stock');
        res.json({
            location: { id: String(local._id), name: local.name, kind: local.kind, note: local.note || '', updatedAt: local.updatedAt },
            items: itens.map((p) => ({
                id: String(p._id), name: p.name, description: p.description, details: p.details || '', aliases: p.aliases || [], categoryName: p.category?.name || 'Sem categoria',
                unit: p.unit, quantity: p.quantity || 0, looseQuantity: p.looseQuantity || 0, fractionUnit: p.fractionUnit || '',
                inStock: (p.quantity || 0) > 0 || (p.looseQuantity || 0) > 0, thumbUrl: p.photo?.thumbUrl || '',
            })),
        });
    } catch (error) { next(error); }
});

/** GET /public/info — dados que o formulário, o cartaz e as páginas públicas mostram (dias de retirada). */
router.get('/info', async (req, res, next) => {
    try { const c = await require('../utils/settings').lerConfiguracoes(); res.json({ retiradaDias: c.retiradaDias }); } catch (e) { next(e); }
});

/**
 * GET /public/stock — consulta pública do que há em estoque (QR Code do formulário de pedido).
 * Só leitura, sem login, sem valores financeiros e SEM quantidades: mostra Disponível / Pouco / Sem estoque.
 * O saldo considera o que já está reservado para pedidos autorizados (físico − reservado), então não promete
 * material que já tem destino. A busca e o filtro de categoria são feitos no aparelho (uma carga só).
 */
router.get('/stock', async (req, res, next) => {
    try {
        const { lerConfiguracoes } = require('../utils/settings');
        const { disponivel } = require('../utils/reservation');
        const { perPack } = require('../utils/stock');
        const geral = (await lerConfiguracoes()).estoqueBaixoGeral;
        const itens = await Product.find({ isActive: { $ne: false } })
            .sort({ name: 1 }).limit(5000).populate('category', 'name').lean();
        const locais = new Map((await StorageLocation.find({}).select('name').lean()).map((l) => [String(l._id), l.name]));
        const items = itens.map((p) => {
            const livre = disponivel(p) / (perPack(p) || 1);        // em embalagens, como a tela de Produtos
            const status = livre <= 0 ? 'out' : livre <= (p.reorderPoint ?? geral - 1) ? 'low' : 'ok';
            return {
                id: String(p._id), name: p.name, description: p.description, details: p.details || '', aliases: p.aliases || [],
                categoryId: p.category?._id ? String(p.category._id) : '', categoryName: p.category?.name || 'Sem categoria',
                unit: p.unit, status, inStock: status !== 'out', thumbUrl: p.photo?.thumbUrl || '',
                location: p.storageLocation ? locais.get(String(p.storageLocation)) || '' : '',
            };
        });
        res.json({ updatedAt: new Date().toISOString(), total: items.length, inStock: items.filter((i) => i.inStock).length, items });
    } catch (error) { next(error); }
});

/**
 * GET /public/patrimony-search?q=&categoria= — consulta pública de bens (sem login, sem valores).
 * Sem filtro devolve só as categorias (com contagem); com busca (2+ letras) ou categoria devolve até 40 bens.
 * Serve de "porta de entrada" da plaqueta: mesmo sem o tombamento certo, a pessoa acha o bem pelo nome.
 */
router.get('/patrimony-search', async (req, res, next) => {
    try {
        const q = String(req.query.q || '').trim().slice(0, 60);
        const categoria = String(req.query.categoria || '').trim().slice(0, 80);
        const ativos = { isActive: { $ne: false } };
        // contagem feita em JS (poucos milhares de bens): evita operadores de agregação e funciona em qualquer MongoDB
        const todos = await Patrimony.find({ ...ativos, status: { $ne: 'Baixado' } }).select('classification').lean();
        const contagem = new Map();
        for (const b of todos) contagem.set(b.classification || '', (contagem.get(b.classification || '') || 0) + 1);
        const cats = [...contagem.entries()].map(([_id, total]) => ({ _id, total })).sort((x, y) => y.total - x.total);
        const categorias = cats.map((c) => ({ name: c._id || 'Sem categoria', raw: c._id || '', total: c.total }));

        let resultados = [];
        if (q.length >= 2 || req.query.categoria !== undefined) {
            const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const filtro = { ...ativos };
            if (req.query.categoria !== undefined) filtro.classification = categoria === '' ? { $in: ['', null] } : categoria;
            if (q.length >= 2) {
                const rx = new RegExp(esc(q), 'i');
                filtro.$or = [{ tagNumber: rx }, { name: rx }, { description: rx }];
            }
            const bens = await Patrimony.find(filtro).sort({ tagNumber: 1 }).limit(40)
                .populate('sector', 'name').populate('location', 'name').lean();
            resultados = bens.map((b) => ({
                tagNumber: b.tagNumber, name: b.name, classification: b.classification || '', status: b.status, thumbUrl: b.photo?.thumbUrl || '',
                sectorName: b.sector?.name || '', locationName: b.location?.name || '',
            }));
        }
        res.json({ categorias, resultados, limite: 40 });
    } catch (error) { next(error); }
});

module.exports = router;
