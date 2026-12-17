const mongoose = require('mongoose');
const StorageLocation = require('../models/StorageLocation');
const Product = require('../models/Product');
const toClient = require('../utils/toClient');
const { registrarAuditoria } = require('../utils/audit');

const HEX24 = /^[a-f0-9]{24}$/i;
const esc = (t) => String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const erro = (status, message) => Object.assign(new Error(message), { statusCode: status });

/** Quantos produtos ativos há em cada local (contado em JS: funciona em qualquer MongoDB). */
const contagens = async () => {
    const produtos = await Product.find({ storageLocation: { $ne: null }, isActive: { $ne: false } }).select('storageLocation').lean();
    const mapa = new Map();
    for (const p of produtos) mapa.set(String(p.storageLocation), (mapa.get(String(p.storageLocation)) || 0) + 1);
    return mapa;
};

const idsValidos = (lista) => [...new Set((Array.isArray(lista) ? lista : []).map(String).filter((x) => HEX24.test(x)))];

const dadosDoCorpo = (b = {}) => {
    const name = String(b.name || '').replace(/\s+/g, ' ').trim();
    if (!name) throw erro(400, 'Informe o nome do local (ex.: Armário 7).');
    if (name.length > 60) throw erro(400, 'O nome do local pode ter no máximo 60 caracteres.');
    const kind = StorageLocation.KINDS.includes(b.kind) ? b.kind : 'Armário';
    return { name, kind, note: String(b.note || '').trim().slice(0, 200) };
};

const nomeEmUso = async (name, ignorarId) => {
    const filtro = { name: new RegExp(`^${esc(name)}$`, 'i') };
    if (ignorarId) filtro._id = { $ne: ignorarId };
    return StorageLocation.exists(filtro);
};

/** Põe exatamente estes produtos no local (e tira os que não estão mais na lista). Devolve quantos vieram de outro local. */
const definirItens = async (localId, productIds, { somenteAdicionar = false } = {}) => {
    const ids = idsValidos(productIds);
    let vieramDeOutro = 0;
    if (ids.length) {
        const antes = await Product.find({ _id: { $in: ids }, storageLocation: { $nin: [null, localId] } }).select('_id').lean();
        vieramDeOutro = antes.length;
        await Product.updateMany({ _id: { $in: ids } }, { $set: { storageLocation: localId } });
    }
    if (!somenteAdicionar) await Product.updateMany({ storageLocation: localId, _id: { $nin: ids } }, { $set: { storageLocation: null } });
    return { total: ids.length, vieramDeOutro };
};

/** GET /storage-locations — todos os locais, com a quantidade de itens. */
exports.list = async (req, res, next) => {
    try {
        const [locais, cont] = await Promise.all([StorageLocation.find({}).sort({ name: 1 }).lean(), contagens()]);
        res.json(toClient(locais.map((l) => ({ ...l, itemCount: cont.get(String(l._id)) || 0 }))));
    } catch (e) { next(e); }
};

/** GET /storage-locations/:id — o local e os itens que estão nele. */
exports.get = async (req, res, next) => {
    try {
        if (!HEX24.test(req.params.id)) return res.status(404).json({ message: 'Local não encontrado.' });
        const local = await StorageLocation.findById(req.params.id).lean();
        if (!local) return res.status(404).json({ message: 'Local não encontrado.' });
        const itens = await Product.find({ storageLocation: local._id, isActive: { $ne: false } }).sort({ name: 1 }).select('name description unit quantity').lean();
        res.json(toClient({ ...local, items: itens }));
    } catch (e) { next(e); }
};

/** POST /storage-locations { name, kind, note, productIds[] } — cria o local já com os itens que ficam nele. */
exports.create = async (req, res, next) => {
    try {
        const dados = dadosDoCorpo(req.body);
        if (await nomeEmUso(dados.name)) throw erro(409, `Já existe um local chamado "${dados.name}".`);
        const local = await StorageLocation.create({ ...dados, createdBy: req.user?.id });
        const r = await definirItens(local._id, req.body.productIds, { somenteAdicionar: true });
        registrarAuditoria(req, { acao: 'criar', entidade: 'local de armazenamento', entidadeId: local._id, descricao: `Criou ${dados.kind.toLowerCase()} "${dados.name}" com ${r.total} item(ns)` });
        res.status(201).json(toClient({ ...local.toObject(), itemCount: r.total, vieramDeOutro: r.vieramDeOutro }));
    } catch (e) { if (e.statusCode) return res.status(e.statusCode).json({ message: e.message }); next(e); }
};

/** PUT /storage-locations/:id { name, kind, note, productIds? } — com productIds, a lista passa a ser exatamente essa. */
exports.update = async (req, res, next) => {
    try {
        if (!HEX24.test(req.params.id)) throw erro(404, 'Local não encontrado.');
        const atual = await StorageLocation.findById(req.params.id);
        if (!atual) throw erro(404, 'Local não encontrado.');
        const dados = dadosDoCorpo(req.body);
        if (await nomeEmUso(dados.name, atual._id)) throw erro(409, `Já existe um local chamado "${dados.name}".`);
        Object.assign(atual, dados);
        await atual.save();
        let r = null;
        if (Array.isArray(req.body.productIds)) r = await definirItens(atual._id, req.body.productIds);
        const total = r ? r.total : (await contagens()).get(String(atual._id)) || 0;
        registrarAuditoria(req, { acao: 'alterar', entidade: 'local de armazenamento', entidadeId: atual._id, descricao: `Alterou ${dados.kind.toLowerCase()} "${dados.name}"${r ? ` (${r.total} item(ns))` : ''}` });
        res.json(toClient({ ...atual.toObject(), itemCount: total, vieramDeOutro: r?.vieramDeOutro || 0 }));
    } catch (e) { if (e.statusCode) return res.status(e.statusCode).json({ message: e.message }); next(e); }
};

/** DELETE /storage-locations/:id — os produtos ficam, só perdem a localização. */
exports.remove = async (req, res, next) => {
    try {
        if (!HEX24.test(req.params.id)) throw erro(404, 'Local não encontrado.');
        const local = await StorageLocation.findByIdAndDelete(req.params.id);
        if (!local) throw erro(404, 'Local não encontrado.');
        const r = await Product.updateMany({ storageLocation: local._id }, { $set: { storageLocation: null } });
        registrarAuditoria(req, { acao: 'excluir', entidade: 'local de armazenamento', entidadeId: local._id, descricao: `Excluiu ${String(local.kind).toLowerCase()} "${local.name}" (${r.modifiedCount ?? r.nModified ?? 0} item(ns) ficaram sem local)` });
        res.status(204).send();
    } catch (e) { if (e.statusCode) return res.status(e.statusCode).json({ message: e.message }); next(e); }
};

/** Define o local de vários produtos de uma vez (usado ao dar entrada). Ignora ids inválidos. */
exports.atribuirProdutos = async (pares) => {
    const ops = (pares || []).filter((p) => HEX24.test(String(p.productId)) && HEX24.test(String(p.storageLocationId)))
        .map((p) => ({ updateOne: { filter: { _id: p.productId }, update: { $set: { storageLocation: p.storageLocationId } } } }));
    if (ops.length) await Product.bulkWrite(ops);
};
exports.mongoose = mongoose;
