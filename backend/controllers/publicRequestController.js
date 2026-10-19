/**
 * Pedido de material pelo QR Code do setor — SEM LOGIN.
 *
 * Cada setor tem um código próprio (requestToken) impresso em um cartaz.
 * Quem estiver no setor lê o QR pelo celular, escolhe os itens, escreve o nome
 * e envia. O pedido entra como PENDENTE, marcado como "via QR", e segue o mesmo
 * fluxo de aprovação dos demais.
 */
const Sector = require('../models/Sector');
const Product = require('../models/Product');
const Order = require('../models/Order');
const { isFractionable } = require('../utils/stock');
const { validarNomeSolicitante } = require('../utils/requesterName');

// Limite simples por setor/IP: evita envios repetidos por engano ou brincadeira
const janelaMs = 10 * 60 * 1000;
const limitePorJanela = 8;
const envios = new Map();

const dentroDoLimite = (chave) => {
    const agora = Date.now();
    const lista = (envios.get(chave) || []).filter((t) => agora - t < janelaMs);
    if (lista.length >= limitePorJanela) { envios.set(chave, lista); return false; }
    lista.push(agora);
    envios.set(chave, lista);
    if (envios.size > 500) for (const [k, v] of envios) if (!v.some((t) => agora - t < janelaMs)) envios.delete(k);
    return true;
};

const buscarSetor = (token) => Sector.findOne({ requestToken: String(token || '').trim(), isActive: { $ne: false }, allowPublicRequests: { $ne: false } }).lean();

/** GET /public/request/:token — catálogo para o formulário público. */
exports.getCatalog = async (req, res, next) => {
    try {
        const setor = await buscarSetor(req.params.token);
        if (!setor) return res.status(404).json({ message: 'Este código de setor não é válido. Peça um cartaz novo ao almoxarifado.' });

        const produtos = await Product.find({ isActive: { $ne: false } })
            .select('name description unit quantity category fractionUnit unitsPerPack looseQuantity')
            .populate('category', 'name').sort({ name: 1 }).lean();

        // Nomes já usados neste setor: viram sugestões no formulário (evita variações do mesmo nome)
        const recentes = await Order.find({ sectorId: setor._id, requesterName: { $nin: ['', null] } })
            .sort({ createdAt: -1 }).limit(60).select('requesterName requesterContact').lean();
        const vistos = new Map();
        for (const o of recentes) if (!vistos.has(o.requesterName)) vistos.set(o.requesterName, o.requesterContact || '');

        res.json({
            sector: { id: String(setor._id), name: setor.name },
            knownRequesters: [...vistos].slice(0, 20).map(([name, contact]) => ({ name, contact })),
            products: produtos.map((p) => ({
                id: String(p._id),
                name: p.name,
                description: p.description,
                unit: p.unit,
                categoryName: p.category?.name || 'Sem categoria',
                available: p.quantity > 0 || (p.looseQuantity || 0) > 0,   // não mostramos o saldo exato ao público
                fractionUnit: isFractionable(p) ? p.fractionUnit : '',
                unitsPerPack: isFractionable(p) ? p.unitsPerPack : 1,
            })),
        });
    } catch (error) {
        next(error);
    }
};

/** POST /public/request/:token — cria o pedido pendente. */
exports.createRequest = async (req, res, next) => {
    try {
        const setor = await buscarSetor(req.params.token);
        if (!setor) return res.status(404).json({ message: 'Código de setor inválido.' });

        const chave = `${setor._id}|${req.ip}`;
        if (!dentroDoLimite(chave)) {
            return res.status(429).json({ message: 'Muitos pedidos enviados deste setor nos últimos minutos. Aguarde um pouco ou procure o almoxarifado.' });
        }

        const checagem = validarNomeSolicitante(req.body?.requesterName);
        if (!checagem.ok) return res.status(400).json({ message: checagem.message });
        const nome = checagem.nome;

        const itensRecebidos = Array.isArray(req.body?.items) ? req.body.items : [];
        const mapa = new Map();
        for (const item of itensRecebidos) {
            const id = String(item?.productId || '');
            if (!/^[a-f0-9]{24}$/i.test(id)) continue;
            const unitType = item.unitType === 'fraction' ? 'fraction' : 'pack';
            const quantidade = Math.floor(Number(item.quantity) || 0);
            if (quantidade < 1 || quantidade > 9999) continue;
            const chaveItem = `${id}|${unitType}`;
            mapa.set(chaveItem, { productId: id, unitType, quantity: (mapa.get(chaveItem)?.quantity || 0) + quantidade });
        }
        const itens = [...mapa.values()];
        if (!itens.length) return res.status(400).json({ message: 'Escolha ao menos um item.' });
        if (itens.length > 50) return res.status(400).json({ message: 'Máximo de 50 itens por pedido.' });

        const produtos = await Product.find({ _id: { $in: itens.map((i) => i.productId) }, isActive: { $ne: false } })
            .select('name fractionUnit unitsPerPack').lean();
        if (produtos.length !== new Set(itens.map((i) => i.productId)).size) {
            return res.status(400).json({ message: 'Um dos produtos não está mais disponível. Atualize a página.' });
        }
        const porId = new Map(produtos.map((p) => [String(p._id), p]));
        const fracaoInvalida = itens.find((i) => i.unitType === 'fraction' && !isFractionable(porId.get(i.productId)));
        if (fracaoInvalida) return res.status(400).json({ message: `${porId.get(fracaoInvalida.productId).name} não pode ser pedido fracionado.` });

        const pedido = await Order.create({
            sectorId: setor._id,
            items: itens,
            origin: 'qr',
            requesterName: nome,
            requesterContact: String(req.body?.requesterContact || '').trim().slice(0, 120),
            comments: String(req.body?.comments || '').trim().slice(0, 1000),
        });

        res.status(201).json({
            message: 'Pedido enviado! O almoxarifado vai analisar e avisar quando estiver liberado.',
            protocol: pedido.number ? String(pedido.number) : String(pedido._id).slice(-6).toUpperCase(),
            sector: setor.name,
            items: itens.length,
        });
    } catch (error) {
        next(error);
    }
};
