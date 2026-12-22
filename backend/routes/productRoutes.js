const express = require('express');
const Product = require('../models/Product');
const productController = require('../controllers/genericController')(Product, 'category');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');
const validate = require('../middleware/validate');
const { productSchema } = require('../validators/productValidator');
const toClient = require('../utils/toClient');

const router = express.Router();

// Listagem de produtos (usuários autenticados)
router.get('/', authenticateToken, async (req, res, next) => {
    try {
        const { includeInactive } = req.query;
        let query = { isActive: { $ne: false } };
        
        if (includeInactive === 'true') {
            query = {}; // Retorna tudo
        }

        const products = await Product.find(query).sort({ name: 1 }).populate({ path: 'category', select: 'name' }).lean();
        res.json(toClient(products));
    } catch (error) {
        next(error);
    }
});
// Padronização de unidades: o que está em uso e unificação de sinônimos (ex.: "UN" e "Unidade")
const { mapUnit } = require('../utils/unitMapping');
const { registrarAuditoria } = require('../utils/audit');
// Duplicados: listar grupos, mesclar e marcar "não são o mesmo produto"
router.get('/duplicates', requirePermission(PERMISSIONS.PRODUCT_WRITE), async (req, res, next) => {
    try { res.json(await require('../utils/duplicates').encontrarDuplicados({ limite: Math.min(1, Math.max(0.5, Number(req.query.limite) || 0.75)) })); }
    catch (e) { next(e); }
});
router.post('/merge', requirePermission(PERMISSIONS.PRODUCT_WRITE), async (req, res, next) => {
    try {
        const r = await require('../utils/duplicates').mesclar({ manterId: String(req.body?.keepId || ''), mesclarIds: Array.isArray(req.body?.mergeIds) ? req.body.mergeIds : [] });
        require('../utils/audit').registrarAuditoria(req, { acao: 'mesclar', entidade: 'produto', entidadeId: req.body.keepId, descricao: `Mesclou ${r.mesclados.map((n) => `"${n}"`).join(', ')} em "${r.mantido}" (${r.documentosAtualizados} documento(s) atualizados)` });
        res.json(r);
    } catch (e) { if (e.statusCode) return res.status(e.statusCode).json({ message: e.message }); next(e); }
});
router.post('/:id/distinct', requirePermission(PERMISSIONS.PRODUCT_WRITE), async (req, res, next) => {
    try {
        const Product = require('../models/Product');
        const outros = (Array.isArray(req.body?.others) ? req.body.others : []).filter((x) => /^[a-f0-9]{24}$/i.test(x));
        await Product.updateOne({ _id: req.params.id }, { $addToSet: { distinctFrom: { $each: outros } } });
        await Product.updateMany({ _id: { $in: outros } }, { $addToSet: { distinctFrom: req.params.id } });
        res.json({ ok: true });
    } catch (e) { next(e); }
});

router.get('/units-summary', requirePermission(PERMISSIONS.PRODUCT_WRITE), async (req, res, next) => {
    try {
        const Product = require('../models/Product');
        const produtos = await Product.find({ isActive: { $ne: false } }).select('name unit').lean();
        const grupos = new Map();
        for (const p of produtos) {
            const u = String(p.unit || '').trim() || '(vazio)';
            if (!grupos.has(u)) grupos.set(u, { unit: u, count: 0, exemplos: [] });
            const g = grupos.get(u); g.count++; if (g.exemplos.length < 3) g.exemplos.push(p.name);
        }
        const lista = [...grupos.values()].map((g) => {
            const sugerida = mapUnit(g.unit === '(vazio)' ? '' : g.unit);
            return { ...g, sugestao: sugerida.source === 'nota' && sugerida.unit !== g.unit ? sugerida.unit : null };
        }).sort((a, b) => b.count - a.count);
        res.json(lista);
    } catch (e) { next(e); }
});
router.post('/units-merge', requirePermission(PERMISSIONS.PRODUCT_WRITE), async (req, res, next) => {
    try {
        const Product = require('../models/Product');
        const de = (Array.isArray(req.body?.from) ? req.body.from : []).map((u) => String(u)).filter(Boolean);
        const para = String(req.body?.to || '').trim();
        if (!de.length || !para) return res.status(400).json({ message: 'Informe as unidades de origem e a unidade final.' });
        if (para.length > 40) return res.status(400).json({ message: 'Nome de unidade muito longo.' });
        const filtro = { unit: { $in: de.map((u) => (u === '(vazio)' ? '' : u)) } };
        const r = await Product.updateMany(filtro, { $set: { unit: para } });
        registrarAuditoria(req, { acao: 'unificar_unidades', entidade: 'produto', descricao: `Unificou unidades ${de.map((u) => `"${u}"`).join(', ')} → "${para}" (${r.modifiedCount} produto(s))` });
        res.json({ message: `${r.modifiedCount} produto(s) passaram a usar "${para}".`, alterados: r.modifiedCount });
    } catch (e) { next(e); }
});

// Apelidos: sugestões para um ou vários nomes (entrada manual e importação de XML)
const apelidos = require('../utils/aliases');
router.post('/alias-suggestions', requirePermission(PERMISSIONS.PRODUCT_WRITE), async (req, res, next) => {
    try {
        const nomes = (Array.isArray(req.body?.names) ? req.body.names : []).map((n) => String(n || '').slice(0, 200)).slice(0, 300);
        const ja = Array.isArray(req.body?.current) ? req.body.current : [];
        const ctx = await apelidos.carregarContexto();
        res.json(nomes.map((name) => ({ name, suggestions: apelidos.sugerir(name, ctx, ja) })));
    } catch (e) { next(e); }
});
// Revisão do catálogo: produtos SEM apelido que já têm sugestão
router.get('/alias-review', requirePermission(PERMISSIONS.PRODUCT_WRITE), async (req, res, next) => {
    try {
        const ctx = await apelidos.carregarContexto();
        const produtos = await Product.find({ isActive: { $ne: false }, $or: [{ aliases: { $exists: false } }, { aliases: { $size: 0 } }] })
            .select('name description category').populate('category', 'name').sort({ name: 1 }).lean();
        const lista = [];
        for (const p of produtos) {
            const suggestions = apelidos.sugerir(p.name, ctx);
            if (suggestions.length) lista.push({ id: String(p._id), name: p.name, description: p.description, category: p.category?.name || '', suggestions });
        }
        res.json({ totalSemApelido: produtos.length, items: lista });
    } catch (e) { next(e); }
});
router.post('/aliases-apply', requirePermission(PERMISSIONS.PRODUCT_WRITE), async (req, res, next) => {
    try {
        const itens = (Array.isArray(req.body?.items) ? req.body.items : []).slice(0, 500);
        let atualizados = 0;
        for (const it of itens) {
            if (!/^[a-f0-9]{24}$/i.test(String(it?.id || ''))) continue;
            const p = await Product.findById(it.id).select('name aliases');
            if (!p) continue;
            const novos = apelidos.limparApelidos([...(p.aliases || []), ...(Array.isArray(it.aliases) ? it.aliases : [])], p.name);
            if (novos.length === (p.aliases || []).length) continue;
            p.aliases = novos; await p.save(); atualizados++;
            apelidos.aprender(p.name, novos);
        }
        registrarAuditoria(req, { acao: 'editar', entidade: 'produto', descricao: `Aplicou apelidos sugeridos em ${atualizados} produto(s)` });
        res.json({ atualizados });
    } catch (e) { next(e); }
});

// Fotos dos produtos
const multer = require('multer');
const fotos = require('../controllers/productPhotoController');
const uploadFoto = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 2 } });
router.get('/photo-suggestion', requirePermission(PERMISSIONS.PRODUCT_WRITE), fotos.suggest);
router.get('/photo-suggestion-name', requirePermission(PERMISSIONS.PRODUCT_WRITE), fotos.suggestByName);
router.get('/photo-proxy', requirePermission(PERMISSIONS.PRODUCT_WRITE), fotos.proxy);
router.post('/:id/photo', requirePermission(PERMISSIONS.PRODUCT_WRITE), uploadFoto.fields([{ name: 'photo', maxCount: 1 }, { name: 'thumb', maxCount: 1 }]), fotos.upload);
router.delete('/:id/photo', requirePermission(PERMISSIONS.PRODUCT_WRITE), fotos.remove);


/**
 * GET /products/:id/linked-orders — pedidos ligados ao produto (histórico do produto).
 * Cada bloco só vem para quem tem permissão de ver aquele tipo de pedido; os demais voltam como null.
 */
router.get('/:id/linked-orders', authenticateToken, async (req, res, next) => {
    try {
        if (!/^[a-f0-9]{24}$/i.test(req.params.id)) return res.status(400).json({ message: 'Produto inválido.' });
        const { can } = require('../config/permissions');
        const u = require('../utils/pedidosDoProduto');
        const out = { material: null, compra: null, solicitacoes: null, limite: u.LIMITE };
        if (can(req.user, PERMISSIONS.ORDER_READ_ALL)) {
            const q = { 'items.productId': req.params.id };
            const [lista, total] = await Promise.all([
                require('../models/Order').find(q).sort({ createdAt: -1 }).limit(u.LIMITE).populate('sectorId', 'name').populate('createdBy', 'name username').lean(),
                require('../models/Order').countDocuments(q),
            ]);
            out.material = { total, itens: u.montarMaterial(req.params.id, lista) };
        }
        if (can(req.user, PERMISSIONS.ENTRY_WRITE)) {
            const qc = { 'items.productId': req.params.id };
            const qs = { productId: req.params.id };
            const [compras, totalCompras, sol, totalSol] = await Promise.all([
                require('../models/PurchaseOrder').find(qc).sort({ createdAt: -1 }).limit(u.LIMITE).populate('supplierId', 'name tradeName').lean(),
                require('../models/PurchaseOrder').countDocuments(qc),
                require('../models/PurchaseRequest').find(qs).sort({ createdAt: -1 }).limit(u.LIMITE).populate('sectorId', 'name').populate('requestedBy', 'name username').lean(),
                require('../models/PurchaseRequest').countDocuments(qs),
            ]);
            out.compra = { total: totalCompras, itens: u.montarCompra(req.params.id, compras) };
            out.solicitacoes = { total: totalSol, itens: u.montarSolicitacoes(sol) };
        }
        res.json(out);
    } catch (error) { next(error); }
});
router.get('/:id', authenticateToken, productController.getById);

// Acesso de admin para criar, atualizar e deletar
const Order = require('../models/Order');
const ProductEntry = require('../models/ProductEntry');

// Acesso de admin para criar, atualizar e deletar
/**
 * Impede nome IDÊNTICO a outro produto ativo (ignorando acentos, maiúsculas e pontuação).
 * Nomes apenas parecidos continuam permitidos (o cadastro já mostra o aviso).
 */
const nomeUnico = async (req, res, next) => {
    try {
        const nome = String(req.body?.name || '');
        if (!nome.trim()) return next();
        const { preparar } = require('../utils/similar');
        const chave = preparar(nome).chave;
        const Product = require('../models/Product');
        const candidatos = await Product.find({ isActive: { $ne: false }, _id: { $ne: req.params.id || null } }).select('name').lean();
        const igual = candidatos.find((p) => preparar(p.name).chave === chave);
        if (igual) return res.status(409).json({ message: `Já existe um produto com este nome: "${igual.name}". Use o existente ou diferencie o nome (marca, tamanho, cor).`, existingId: String(igual._id) });
        next();
    } catch (e) { next(e); }
};

// Local de armazenamento vazio = tirar a localização (o Mongoose não converte '' em ObjectId)
// Apelidos digitados: limpa a lista e, se o produto foi salvo, guarda no dicionário aprendido
const tratarApelidos = (req, res, next) => {
    if (req.body && 'aliases' in req.body) req.body.aliases = apelidos.limparApelidos(req.body.aliases, req.body.name);
    const { name, aliases } = req.body || {};
    if (Array.isArray(aliases) && aliases.length) res.on('finish', () => { if (res.statusCode < 300) apelidos.aprender(name, aliases); });
    next();
};
const limparLocal = (req, res, next) => { if (req.body && req.body.storageLocation === '') req.body.storageLocation = null; next(); };

router.post('/', requirePermission(PERMISSIONS.PRODUCT_WRITE), limparLocal, tratarApelidos, validate(productSchema), nomeUnico, productController.create);
router.put('/:id', requirePermission(PERMISSIONS.PRODUCT_WRITE), limparLocal, tratarApelidos, validate(productSchema), nomeUnico, productController.update);

router.delete('/:id', requirePermission(PERMISSIONS.PRODUCT_WRITE), async (req, res, next) => {
    try {
        const { id } = req.params;
        
        // Verifica se o produto existe
        const product = await Product.findById(id);
        if (!product) {
            return res.status(404).json({ message: 'Produto não encontrado.' });
        }

        // Se o produto está em uso, fazemos Soft Delete (desativação)
        const [isUsedInOrder, isUsedInEntry] = await Promise.all([
            Order.exists({ 'items.productId': id }),
            ProductEntry.exists({ 'items.productId': id })
        ]);
        
        if (isUsedInOrder || isUsedInEntry) {
            product.isActive = false;
            await product.save();
            registrarAuditoria(req, { acao: 'desativar', entidade: 'produto', entidadeId: id, descricao: `Desativou o produto "${product.name}" (mantido no histórico)` });
            return res.status(200).json({ 
                message: 'Produto desativado com sucesso (mantido no histórico por estar vinculado a pedidos ou entradas).',
                softDeleted: true 
            });
        }

        // Se NÃO está em uso, podemos remover fisicamente (opcional, ou manter soft delete para tudo)
        // Para consistência total solicitada, vamos usar soft delete para tudo ou seguir o padrão de remover se livre.
        // O usuário pediu "possibilidade de excluir... vinculado a um pedido".
        // Vou manter a remoção física se estiver livre para não entulhar o banco sem necessidade,
        // mas o soft delete resolve o problema do "vínculo".
        
        await Product.findByIdAndDelete(id);
        registrarAuditoria(req, { acao: 'excluir', entidade: 'produto', entidadeId: id, descricao: `Excluiu o produto "${product.name}"` });
        res.status(204).send();
    } catch (error) {
        next(error);
    }
});

module.exports = router;
