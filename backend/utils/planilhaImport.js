/**
 * Importa os bens da planilha usada pela "Ficha de Identificação do Setor"
 * (arquivo backend/data/patrimonio_planilha.json, extraído da ficha_patrimonial_4.html).
 *
 * Regras:
 *  - Local  = coluna "local" da planilha (ex.: "Coordenação (1° andar)")
 *  - Setor  = local sem o complemento entre parênteses (ex.: "Coordenação")
 *  - Etiqueta vazia -> tombamento gerado "SE-0001", "SE-0002"... (sem etiqueta)
 *  - Bens que JÁ existem (mesmo tombamento) NÃO são sobrescritos: apenas
 *    classificação e nota fiscal são completadas se estiverem vazias.
 *    Assim, um backup restaurado antes (com bens já movimentados) é preservado.
 */
const path = require('path');
const fs = require('fs');
const Patrimony = require('../models/Patrimony');
const PatrimonySector = require('../models/PatrimonySector');
const PatrimonyLocation = require('../models/PatrimonyLocation');

const DEFAULT_FILE = path.join(__dirname, '..', 'data', 'patrimonio_planilha.json');

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const key = (s) => clean(s).toLowerCase();

const sectorFromLocal = (local) => {
    const base = clean(local).replace(/\s*\([^)]*\)\s*$/, '').trim();
    return base || clean(local);
};

const parseDateBR = (s) => {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(clean(s));
    if (!m) return null;
    // Meio-dia UTC evita que o fuso desloque a data para o dia anterior
    return new Date(Date.UTC(+m[3], +m[2] - 1, +m[1], 12, 0, 0));
};

async function loadCache(Model) {
    const docs = await Model.find({}).lean();
    return new Map(docs.map((d) => [key(d.name), d]));
}

async function ensure(Model, cache, name, extra = {}) {
    const k = key(name);
    if (cache.has(k)) return cache.get(k)._id;
    const doc = await Model.create({ name: clean(name), isActive: true, ...extra });
    cache.set(k, doc.toObject());
    return doc._id;
}

async function importPlanilha({ file = DEFAULT_FILE, rows } = {}) {
    const data = rows || JSON.parse(fs.readFileSync(file, 'utf8'));
    const sectors = await loadCache(PatrimonySector);
    const locations = await loadCache(PatrimonyLocation);

    const existing = new Map((await Patrimony.find({}).select('tagNumber classification invoiceNumber').lean()).map((p) => [p.tagNumber, p]));

    const toInsert = [];
    const toFill = [];
    let semEtiqueta = 0;
    const seenTags = new Set();
    const report = { total: data.length, inserted: 0, completed: 0, skipped: 0, sectorsCreated: 0, locationsCreated: 0, warnings: [] };
    const sectorsBefore = sectors.size;
    const locationsBefore = locations.size;

    for (let i = 0; i < data.length; i++) {
        const row = data[i];
        const local = clean(row.local) || 'Sem local definido';
        const sectorId = await ensure(PatrimonySector, sectors, sectorFromLocal(local), { description: 'Criado pela importação da planilha patrimonial' });
        const locationId = await ensure(PatrimonyLocation, locations, local, { description: `Setor: ${sectorFromLocal(local)}` });

        let tag = clean(row.etiqueta);
        if (!tag) {
            semEtiqueta++;
            tag = `SE-${String(i + 1).padStart(4, '0')}`;
        }
        if (seenTags.has(tag)) {
            report.warnings.push(`Etiqueta ${tag} repetida na planilha (linha ${i + 1}) — ignorada.`);
            report.skipped++;
            continue;
        }
        seenTags.add(tag);

        const descricao = clean(row.descricao) || 'Bem sem descrição';
        const classification = clean(row.classificacao);
        const invoiceNumber = clean(row.nota_fiscal);

        const current = existing.get(tag);
        if (current) {
            const set = {};
            if (!current.classification && classification) set.classification = classification;
            if (!current.invoiceNumber && invoiceNumber) set.invoiceNumber = invoiceNumber;
            if (Object.keys(set).length) toFill.push({ updateOne: { filter: { _id: current._id }, update: { $set: set } } });
            else report.skipped++;
            continue;
        }

        toInsert.push({
            name: descricao.length > 120 ? `${descricao.slice(0, 117)}...` : descricao,
            description: descricao,
            tagNumber: tag,
            quantity: 1,
            sector: sectorId,
            location: locationId,
            status: 'Ativo',
            acquisitionDate: parseDateBR(row.data_nota) || new Date(),
            value: Number(row.valor) || 0,
            classification,
            invoiceNumber,
            isActive: true,
        });
    }

    for (let i = 0; i < toInsert.length; i += 500) {
        const r = await Patrimony.insertMany(toInsert.slice(i, i + 500), { ordered: false });
        report.inserted += r.length;
        try {
            await require('../models/PatrimonyEvent').insertMany(r.map((b) => ({ patrimonyId: b._id, tagNumber: b.tagNumber, type: 'cadastro', description: 'Bem importado da planilha patrimonial', byName: 'Importação' })), { ordered: false });
        } catch { /* histórico é complementar: não derruba a importação */ }
    }
    if (toFill.length) {
        const r = await Patrimony.bulkWrite(toFill, { ordered: false });
        report.completed = r.modifiedCount || 0;
    }
    report.sectorsCreated = sectors.size - sectorsBefore;
    report.locationsCreated = locations.size - locationsBefore;
    if (semEtiqueta) report.warnings.push(`${semEtiqueta} bem(ns) sem etiqueta receberam tombamento provisório "SE-xxxx".`);
    return report;
}

module.exports = { importPlanilha, sectorFromLocal, DEFAULT_FILE };
