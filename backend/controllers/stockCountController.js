/**
 * Inventário: alinhar o estoque físico com o sistema.
 *
 * Fluxo: abrir contagem (foto dos saldos) → contar fisicamente → conferir
 * divergências → aplicar o ajuste (por quem tem permissão) → relatório de acurácia.
 * Nada é alterado no estoque antes da conciliação.
 */
const StockCount = require('../models/StockCount');
const Product = require('../models/Product');
const toClient = require('../utils/toClient');
const { perPack, isFractionable } = require('../utils/stock');
const { registrarAuditoria } = require('../utils/audit');

const POPULATE = [
    { path: 'items.productId', select: 'name description aliases unit quantity looseQuantity reservedUnits fractionUnit unitsPerPack price category barcode', populate: { path: 'category', select: 'name' } },
    { path: 'startedBy', select: 'name' },
    { path: 'closedBy', select: 'name' },
    { path: 'items.countedBy', select: 'name' },
    { path: 'scopeCategories', select: 'name' },
];

const carregar = (id) => StockCount.findById(id).populate(POPULATE).lean().then(toClient);

/** Converte saldo (embalagens + avulsas) para unidades básicas. */
const emUnidades = (produto, embalagens, avulsas) => (Number(embalagens) || 0) * perPack(produto) + (isFractionable(produto) ? Number(avulsas) || 0 : 0);

/** GET /stock-counts — resumo das contagens (sem os itens, para a tela abrir rápido). */
exports.list = async (req, res, next) => {
    try {
        const docs = await StockCount.find({}).sort({ createdAt: -1 }).limit(30)
            .populate([{ path: 'startedBy', select: 'name' }, { path: 'closedBy', select: 'name' }, { path: 'scopeCategories', select: 'name' }])
            .lean();
        res.json(toClient(docs.map((d) => {
            const contados = (d.items || []).filter((i) => i.countedQuantity !== null && i.countedQuantity !== undefined).length;
            const { items, ...resto } = d;
            return { ...resto, totalItems: (items || []).length, countedItems: contados };
        })));
    } catch (error) { next(error); }
};

/**
 * GET /stock-counts/:id/changes?since=ISO — o que mudou desde a última consulta.
 * Permite que duas pessoas contem ao mesmo tempo vendo o trabalho uma da outra.
 */
exports.changes = async (req, res, next) => {
    try {
        const desde = req.query.since ? new Date(req.query.since) : new Date(0);
        const doc = await StockCount.findById(req.params.id).populate(POPULATE).lean();
        if (!doc) return res.status(404).json({ message: 'Contagem não encontrada.' });
        const alterados = (doc.items || []).filter((i) => i.countedAt && new Date(i.countedAt) > desde);
        res.json({
            status: doc.status,
            lastChangeAt: doc.lastChangeAt,
            totalItems: (doc.items || []).length,
            countedItems: (doc.items || []).filter((i) => i.countedQuantity !== null && i.countedQuantity !== undefined).length,
            items: toClient(alterados),
        });
    } catch (error) { next(error); }
};

/**
 * POST /stock-counts/:id/sync — inclui na contagem os produtos ativos que ainda não estão nela
 * (cadastrados depois da abertura, por exemplo).
 */
exports.sync = async (req, res, next) => {
    try {
        const contagem = await StockCount.findById(req.params.id);
        if (!contagem) return res.status(404).json({ message: 'Contagem não encontrada.' });
        if (contagem.status !== 'Em contagem') return res.status(400).json({ message: 'Esta contagem já foi encerrada.' });

        const filtro = { isActive: { $ne: false } };
        if (contagem.scopeCategories?.length) filtro.category = { $in: contagem.scopeCategories };
        const produtos = await Product.find(filtro).select('name quantity looseQuantity').lean();
        const jaTem = new Set(contagem.items.map((i) => String(i.productId)));
        const novos = produtos.filter((p) => !jaTem.has(String(p._id)));

        if (novos.length) {
            contagem.items.push(...novos.map((p) => ({
                productId: p._id, expectedQuantity: p.quantity || 0, expectedLoose: p.looseQuantity || 0, countedQuantity: null,
            })));
            contagem.lastChangeAt = new Date();
            await contagem.save();
        }
        res.json({ added: novos.length, count: await carregar(contagem._id) });
    } catch (error) { next(error); }
};

exports.getById = async (req, res, next) => {
    try {
        const doc = await carregar(req.params.id);
        if (!doc) return res.status(404).json({ message: 'Contagem não encontrada.' });
        res.json(doc);
    } catch (error) { next(error); }
};

/**
 * POST /stock-counts — abre a contagem e tira a "foto" dos saldos.
 * Escopo: todas as categorias ou apenas as escolhidas (contagem cíclica).
 */
exports.create = async (req, res, next) => {
    try {
        const categorias = Array.isArray(req.body?.categories) ? req.body.categories.filter((c) => /^[a-f0-9]{24}$/i.test(c)) : [];
        const filtro = { isActive: { $ne: false } };
        if (categorias.length) filtro.category = { $in: categorias };

        const produtos = await Product.find(filtro).select('name quantity looseQuantity').sort({ name: 1 }).lean();
        if (!produtos.length) return res.status(400).json({ message: 'Nenhum produto ativo no escopo escolhido.' });

        const contagem = await StockCount.create({
            name: String(req.body?.name || '').trim() || `Contagem de ${new Date().toLocaleDateString('pt-BR')}`,
            blind: req.body?.blind !== false,
            scopeCategories: categorias,
            startedBy: req.user.id,
            notes: String(req.body?.notes || '').trim(),
            items: produtos.map((p) => ({
                productId: p._id,
                expectedQuantity: p.quantity || 0,
                expectedLoose: p.looseQuantity || 0,
                countedQuantity: null,
            })),
        });
        res.status(201).json(await carregar(contagem._id));
    } catch (error) { next(error); }
};

/** PATCH /stock-counts/:id/items — registra a contagem de um produto. */
exports.countItem = async (req, res, next) => {
    try {
        const contagem = await StockCount.findById(req.params.id);
        if (!contagem) return res.status(404).json({ message: 'Contagem não encontrada.' });
        if (contagem.status !== 'Em contagem') return res.status(400).json({ message: 'Esta contagem já foi encerrada.' });

        const productId = String(req.body?.productId || '');
        const item = contagem.items.find((i) => String(i.productId) === productId);
        if (!item) return res.status(404).json({ message: 'Produto não faz parte desta contagem.' });

        const quantidade = req.body?.countedQuantity;
        if (quantidade === null || quantidade === undefined || quantidade === '') {
            item.countedQuantity = null; item.countedLoose = 0; item.countedAt = undefined; item.countedBy = undefined;
        } else {
            const n = Math.floor(Number(quantidade));
            const avulsas = Math.floor(Number(req.body?.countedLoose) || 0);
            if (isNaN(n) || n < 0 || avulsas < 0) return res.status(400).json({ message: 'Quantidade inválida.' });
            item.countedQuantity = n;
            item.countedLoose = avulsas;
            item.countedAt = new Date();
            item.countedBy = req.user.id;
        }
        item.note = String(req.body?.note || '').trim().slice(0, 300);
        contagem.lastChangeAt = new Date();
        await contagem.save();
        // Devolve só o item alterado: a tela não precisa recarregar a lista inteira
        const atualizado = await StockCount.findById(contagem._id)
            .populate([{ path: 'items.productId', select: 'name unit quantity looseQuantity reservedUnits fractionUnit unitsPerPack price category barcode description', populate: { path: 'category', select: 'name' } }, { path: 'items.countedBy', select: 'name' }])
            .lean();
        const itemAtualizado = (atualizado.items || []).find((i) => String(i.productId?._id || i.productId) === productId);
        res.json({
            item: toClient(itemAtualizado),
            lastChangeAt: contagem.lastChangeAt,
            countedItems: (atualizado.items || []).filter((i) => i.countedQuantity !== null && i.countedQuantity !== undefined).length,
            totalItems: (atualizado.items || []).length,
        });
    } catch (error) { next(error); }
};

/**
 * POST /stock-counts/:id/apply — conciliação: aplica no estoque o que foi contado.
 * Exige permissão diferente da contagem (quem conta não aprova o próprio ajuste).
 */
exports.apply = async (req, res, next) => {
    try {
        const contagem = await StockCount.findById(req.params.id);
        if (!contagem) return res.status(404).json({ message: 'Contagem não encontrada.' });
        if (contagem.status !== 'Em contagem') return res.status(400).json({ message: 'Esta contagem já foi encerrada.' });

        const contados = contagem.items.filter((i) => i.countedQuantity !== null && i.countedQuantity !== undefined);
        if (!contados.length) return res.status(400).json({ message: 'Nenhum item foi contado ainda.' });

        const produtos = await Product.find({ _id: { $in: contados.map((i) => i.productId) } })
            .select('name quantity looseQuantity fractionUnit unitsPerPack price').lean();
        const porId = new Map(produtos.map((p) => [String(p._id), p]));

        const escritas = [];
        const resumo = [];
        for (const item of contados) {
            const produto = porId.get(String(item.productId));
            if (!produto) continue;
            const antesUnidades = emUnidades(produto, produto.quantity, produto.looseQuantity);
            const depoisUnidades = emUnidades(produto, item.countedQuantity, item.countedLoose);
            const loose = isFractionable(produto) ? item.countedLoose || 0 : 0;

            escritas.push({ updateOne: { filter: { _id: produto._id }, update: { $set: { quantity: item.countedQuantity, looseQuantity: loose } } } });
            item.appliedAt = new Date();
            item.appliedQuantity = item.countedQuantity;
            item.appliedLoose = loose;

            if (antesUnidades !== depoisUnidades) {
                const diferencaEmEmbalagens = (depoisUnidades - antesUnidades) / perPack(produto);
                resumo.push({
                    productId: String(produto._id),
                    productName: produto.name,
                    antes: `${produto.quantity} ${produto.unit || ''}${produto.looseQuantity ? ` + ${produto.looseQuantity}` : ''}`.trim(),
                    depois: `${item.countedQuantity}${loose ? ` + ${loose}` : ''}`,
                    diferenca: Math.round(diferencaEmEmbalagens * 1000) / 1000,
                    valor: Math.round(diferencaEmEmbalagens * (produto.price || 0) * 100) / 100,
                });
            }
        }
        if (escritas.length) await Product.bulkWrite(escritas);

        registrarAuditoria(req, { acao: 'conciliar', entidade: 'inventário', entidadeId: contagem._id, descricao: `Conciliou "${contagem.name}": ${resumo.length} ajuste(s)` });
        contagem.status = 'Conciliado';
        contagem.closedAt = new Date();
        contagem.closedBy = req.user.id;
        await contagem.save();

        res.json({
            message: `Estoque ajustado: ${resumo.length} produto(s) com diferença, ${contados.length - resumo.length} conferindo.`,
            adjustments: resumo,
            count: await carregar(contagem._id),
        });
    } catch (error) { next(error); }
};

/** POST /stock-counts/:id/cancel */
exports.cancel = async (req, res, next) => {
    try {
        const contagem = await StockCount.findByIdAndUpdate(req.params.id, { $set: { status: 'Cancelado', closedAt: new Date(), closedBy: req.user.id } }, { returnDocument: 'after' });
        if (!contagem) return res.status(404).json({ message: 'Contagem não encontrada.' });
        res.json(await carregar(contagem._id));
    } catch (error) { next(error); }
};
