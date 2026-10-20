/**
 * Backup e restauração de dados — compatível com:
 *   1) Exportações do MongoDB Compass (um arquivo .json por coleção, em Extended JSON: {"$oid"}, {"$date"})
 *   2) mongoexport (JSON em array ou NDJSON — um documento por linha)
 *   3) Backup gerado por este sistema (arquivo único com todas as coleções)
 *   4) Backup ANTIGO do sistema (v2 — objeto { users, products, ... } com "id" no lugar de "_id")
 *
 * Os documentos são gravados diretamente pelo driver (sem hooks do Mongoose),
 * preservando _id, referências, datas e as senhas já criptografadas.
 */
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const { BSON } = mongoose.mongo;
const { EJSON, ObjectId } = BSON;

// Coleções do sistema (nome real no MongoDB -> descrição)
const COLLECTIONS = {
    users: 'Usuários',
    categories: 'Categorias',
    sectors: 'Setores (almoxarifado)',
    suppliers: 'Fornecedores',
    products: 'Produtos',
    productentries: 'Entradas de produtos (NF)',
    orders: 'Pedidos',
    stockcounts: 'Contagens de inventário',
    patrimonysectors: 'Setores de patrimônio',
    patrimonylocations: 'Locais de patrimônio',
    patrimonyresponsibles: 'Responsáveis de patrimônio',
    patrimonies: 'Patrimônios (fichas)',
    patrimonymovements: 'Movimentações de patrimônio',
    settings: 'Configurações',
    depreciationrules: 'Regras de depreciação',
    auditlogs: 'Trilha de auditoria',
};

// Ordem de restauração: dependências primeiro
const RESTORE_ORDER = Object.keys(COLLECTIONS);

// Apelidos aceitos (nomes de arquivos / chaves do backup antigo)
const ALIASES = {
    user: 'users', usuarios: 'users',
    stockcount: 'stockcounts', inventarios: 'stockcounts', inventario: 'stockcounts', contagens: 'stockcounts',
    auditlog: 'auditlogs', auditoria: 'auditlogs',
    category: 'categories', categorias: 'categories',
    sector: 'sectors', setores: 'sectors',
    supplier: 'suppliers', fornecedores: 'suppliers',
    product: 'products', produtos: 'products',
    productentry: 'productentries', entradas: 'productentries',
    order: 'orders', pedidos: 'orders',
    patrimonysector: 'patrimonysectors',
    patrimonylocation: 'patrimonylocations',
    patrimonyresponsible: 'patrimonyresponsibles',
    patrimony: 'patrimonies', patrimonios: 'patrimonies',
    patrimonymovement: 'patrimonymovements',
};

const REF_FIELDS = new Set([
    'category', 'sector', 'location', 'responsible', 'sectorId', 'createdBy', 'authorizedBy',
    'productId', 'supplierId', 'registeredByUserId', 'patrimonyId', 'originSector', 'destinationSector', 'requestedBy', 'registeredBy',
    'countedBy', 'startedBy', 'closedBy', 'deniedBy', 'deliveredBy',
]);
const DATE_FIELDS = new Set(['createdAt', 'updatedAt', 'authorizedAt', 'issueDate', 'acquisitionDate', 'itemsUpdatedAt', 'returnedAt', 'countedAt', 'appliedAt', 'closedAt', 'deniedAt', 'deliveredAt']);
const HEX24 = /^[a-f0-9]{24}$/i;
const isPlain = (v) => v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;

const normalizeName = (raw) => {
    let base = String(raw || '').split(/[\\/]/).pop();
    base = base.replace(/\.gz$/i, '').replace(/\.(json|ndjson|txt|bson)$/i, '');
    // Compass: "<banco>.<colecao>.json"  -> pega o último segmento
    const parts = base.split('.');
    let name = parts[parts.length - 1];
    name = name.toLowerCase().replace(/[^a-z]/g, '');
    if (COLLECTIONS[name]) return name;
    if (ALIASES[name]) return ALIASES[name];
    return null;
};

/** Converte valores do formato antigo (strings) para tipos do MongoDB. */
const fixValue = (key, value) => {
    if (value === null || value === undefined) return value;
    if (REF_FIELDS.has(key)) {
        if (typeof value === 'string' && HEX24.test(value)) return new ObjectId(value);
        if (typeof value === 'object' && !Array.isArray(value) && !(value instanceof ObjectId)) {
            // Referência populada no backup antigo -> guarda só o id
            const id = value._id || value.id;
            if (id instanceof ObjectId) return id;
            if (typeof id === 'string' && HEX24.test(id)) return new ObjectId(id);
        }
        return value;
    }
    if (DATE_FIELDS.has(key) && typeof value === 'string') {
        const d = new Date(value);
        return isNaN(d) ? value : d;
    }
    if (Array.isArray(value)) return value.map((v) => (isPlain(v) ? fixDoc(v, false) : v));
    if (isPlain(value)) return fixDoc(value, false);
    return value;
};

const fixDoc = (doc, isRoot = true) => {
    const out = {};
    for (const [k, v] of Object.entries(doc)) {
        if (k === '__v') continue;
        if (k === 'id' && (isRoot || (HEX24.test(String(v)) && !doc._id))) continue;
        out[k] = fixValue(k, v);
    }
    if (!isRoot && !out._id && doc.id && HEX24.test(String(doc.id))) out._id = new ObjectId(String(doc.id)); // subdocumentos (ex.: devoluções)
    if (isRoot) {
        if (!out._id && doc.id && HEX24.test(String(doc.id))) out._id = new ObjectId(String(doc.id));
        else if (typeof out._id === 'string' && HEX24.test(out._id)) out._id = new ObjectId(out._id);
    }
    return out;
};

/** Faz o parse do texto de um arquivo (array JSON, objeto ou NDJSON). */
const parseText = (text) => {
    const trimmed = text.replace(/^\uFEFF/, '').trim();
    if (!trimmed) return [];
    try {
        return EJSON.parse(trimmed, { relaxed: true });
    } catch (e) {
        // NDJSON (mongoexport padrão)
        const lines = trimmed.split(/\r?\n/).filter((l) => l.trim());
        return lines.map((l, i) => {
            try { return EJSON.parse(l, { relaxed: true }); } catch (err) {
                throw new Error(`Linha ${i + 1} não é um JSON válido.`);
            }
        });
    }
};

/** Lê um arquivo .bson do mongodump (sequência de documentos BSON). */
const parseBson = (buffer) => {
    const docs = [];
    let offset = 0;
    while (offset + 4 <= buffer.length) {
        const size = buffer.readInt32LE(offset);
        if (size <= 0 || offset + size > buffer.length) break;
        docs.push(BSON.deserialize(buffer.subarray(offset, offset + size), { promoteValues: true }));
        offset += size;
    }
    return docs;
};

/**
 * Recebe [{ name, text } | { name, buffer }] e devolve { colecao: docs[] }.
 * Formatos: .json (array/objeto/NDJSON, Extended JSON) e .bson / .bson.gz (mongodump).
 * Lança erro amigável quando nenhum arquivo é reconhecido.
 */
const parseBackupFiles = (files) => {
    const result = {};
    const ignored = [];
    const add = (col, docs) => {
        result[col] = (result[col] || []).concat(docs.map((d) => fixDoc(d)));
    };

    const zlib = require('zlib');
    for (const file of files) {
        const lower = String(file.name).toLowerCase();
        if (lower.endsWith('.metadata.json') || lower.endsWith('.metadata.json.gz') || lower.endsWith('prelude.json')) continue;
        let buffer = file.buffer;
        if (buffer && lower.endsWith('.gz')) buffer = zlib.gunzipSync(buffer);
        if (lower.endsWith('.bson') || lower.endsWith('.bson.gz')) {
            const col = normalizeName(file.name);
            if (!col) { ignored.push(file.name); continue; }
            add(col, parseBson(buffer));
            continue;
        }
        const text = file.text !== undefined ? file.text : buffer.toString('utf8');
        let parsed;
        try {
            parsed = parseText(text);
        } catch (e) {
            const err = new Error(`Arquivo "${file.name}": ${e.message}`);
            err.statusCode = 400;
            throw err;
        }
        if (Array.isArray(parsed)) {
            const col = normalizeName(file.name);
            if (!col) { ignored.push(file.name); continue; }
            add(col, parsed);
        } else if (parsed && typeof parsed === 'object') {
            // Backup deste sistema: { meta, collections: {...} }  ou antigo: { users: [...], products: [...] }
            const source = parsed.collections && typeof parsed.collections === 'object' ? parsed.collections : parsed;
            let found = false;
            for (const [key, docs] of Object.entries(source)) {
                const col = normalizeName(key);
                if (col && Array.isArray(docs)) { add(col, docs); found = true; }
            }
            if (!found) {
                // Um único documento solto: usa o nome do arquivo
                const col = normalizeName(file.name);
                if (col) add(col, [parsed]); else ignored.push(file.name);
            }
        }
    }
    if (!Object.keys(result).length) {
        const err = new Error('Nenhuma coleção reconhecida nos arquivos enviados. Use arquivos exportados pelo MongoDB Compass (ex.: gap.products.json) ou o backup do sistema.');
        err.statusCode = 400;
        throw err;
    }
    return { collections: result, ignored };
};

/**
 * Restaura as coleções.
 * @param {object} collections { colecao: docs[] }
 * @param {'merge'|'replace'} mode
 *   - merge   (padrão): insere/atualiza pelo _id, mantendo o que já existe no banco.
 *   - replace: apaga as coleções presentes no backup antes de inserir.
 */
const restoreCollections = async (collections, { mode = 'merge', defaultPassword = 'mudar123' } = {}) => {
    const db = mongoose.connection.db;
    const summary = [];
    const hashedDefault = await bcrypt.hash(defaultPassword, 10);

    for (const col of RESTORE_ORDER) {
        const docs = collections[col];
        if (!docs) continue;
        const coll = db.collection(col);
        const report = { collection: col, label: COLLECTIONS[col], received: docs.length, inserted: 0, updated: 0, errors: [] };

        // Usuários vindos do backup antigo não têm senha (o sistema v2 removia a senha na exportação)
        if (col === 'users') {
            let noPwd = 0;
            for (const u of docs) {
                if (!u.password) { u.password = hashedDefault; noPwd++; }
                if (u.username) u.username = String(u.username).toLowerCase();
            }
            if (noPwd) report.errors.push(`${noPwd} usuário(s) sem senha no backup receberam a senha provisória "${defaultPassword}".`);
        }

        if (mode === 'replace') {
            await coll.deleteMany({});
            if (docs.length) {
                try {
                    const r = await coll.insertMany(docs, { ordered: false });
                    report.inserted = r.insertedCount;
                } catch (e) {
                    report.inserted = e.result?.insertedCount ?? e.insertedCount ?? 0;
                    (e.writeErrors || [e]).slice(0, 5).forEach((w) => report.errors.push(w.errmsg || w.message));
                }
            }
        } else {
            // Usuário "admin" criado automaticamente pode conflitar com o do backup (mesmo username)
            if (col === 'users') {
                for (const u of docs) {
                    if (u.username && u._id) await coll.deleteMany({ username: u.username, _id: { $ne: u._id } });
                }
            }
            const ops = docs.map((d) => (d._id
                ? { replaceOne: { filter: { _id: d._id }, replacement: d, upsert: true } }
                : { insertOne: { document: d } }));
            for (let i = 0; i < ops.length; i += 1000) {
                const chunk = ops.slice(i, i + 1000);
                try {
                    const r = await coll.bulkWrite(chunk, { ordered: false });
                    report.inserted += (r.upsertedCount || 0) + (r.insertedCount || 0);
                    report.updated += r.modifiedCount || 0;
                } catch (e) {
                    const r = e.result || {};
                    report.inserted += (r.upsertedCount || r.nUpserted || 0) + (r.insertedCount || r.nInserted || 0);
                    report.updated += r.modifiedCount || r.nModified || 0;
                    (e.writeErrors || [e]).slice(0, 5).forEach((w) => report.errors.push(w.errmsg || w.message));
                }
            }
        }
        summary.push(report);
    }
    return summary;
};

/** Exporta todas as coleções em Extended JSON (mesmo formato do MongoDB Compass). */
const exportAll = async () => {
    const db = mongoose.connection.db;
    const collections = {};
    for (const col of RESTORE_ORDER) {
        collections[col] = await db.collection(col).find({}).toArray();
    }
    return {
        meta: { system: 'GAP - Colégio Americano Batista', version: 3, exportedAt: new Date().toISOString(), database: db.databaseName },
        collections,
    };
};

const toEJSONString = (value, space) => EJSON.stringify(value, null, space, { relaxed: false });

module.exports = { COLLECTIONS, RESTORE_ORDER, parseBackupFiles, restoreCollections, exportAll, toEJSONString, normalizeName };
