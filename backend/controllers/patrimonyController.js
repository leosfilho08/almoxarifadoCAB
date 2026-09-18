const Patrimony = require('../models/Patrimony');
const PatrimonySector = require('../models/PatrimonySector');
const PatrimonyLocation = require('../models/PatrimonyLocation');
const PatrimonyResponsible = require('../models/PatrimonyResponsible');
const createGenericController = require('./genericController');
const csv = require('csv-parser');
const { Readable } = require('stream');
const toClient = require('../utils/toClient');

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Inicializa o controlador genérico para Patrimônio
const PATRIMONY_POPULATE = [
    { path: 'sector', select: 'name' },
    { path: 'location', select: 'name' },
    { path: 'responsible', select: 'name email phone' },
];
const patrimonyController = createGenericController(Patrimony, PATRIMONY_POPULATE);

// Listagem ordenada pelo número da etiqueta (ordem numérica: 2 < 10 < 100)
patrimonyController.getAll = async (req, res, next) => {
    try {
        const docs = await Patrimony.find({ isActive: { $ne: false } }).populate(PATRIMONY_POPULATE).lean();
        const collator = new Intl.Collator('pt-BR', { numeric: true });
        docs.sort((a, b) => collator.compare(String(a.tagNumber), String(b.tagNumber)));
        res.json(toClient(docs));
    } catch (error) {
        next(error);
    }
};

patrimonyController.importCSV = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ message: 'Nenhum arquivo enviado.' });
        }

        const results = {
            success: 0,
            deleted: 0,
            errors: []
        };

        const rows = [];
        const bufferStream = new Readable();
        bufferStream.push(req.file.buffer);
        bufferStream.push(null);

        // Detect separator by reading the first line
        const firstLine = req.file.buffer.toString().split('\n')[0];
        const separator = firstLine.includes(';') ? ';' : ',';

        await new Promise((resolve, reject) => {
            bufferStream
                .pipe(csv({ separator }))
                .on('data', (data) => rows.push(data))
                .on('end', resolve)
                .on('error', reject);
        });

        if (rows.length === 0) {
            return res.status(400).json({ message: 'O arquivo CSV está vazio ou o formato é inválido.' });
        }

        for (const [index, row] of rows.entries()) {
            const linhaNum = index + 2; 
            try {
                // Normalize keys (handle case and whitespace)
                const normalizedRow = {};
                Object.keys(row).forEach(key => {
                    normalizedRow[key.trim().toLowerCase()] = row[key];
                });

                const acao = (normalizedRow['ação'] || normalizedRow['acao'] || '').trim().toUpperCase();
                const tombamento = (normalizedRow['tombamento'] || '').trim();

                if (!tombamento) {
                    results.errors.push(`Linha ${linhaNum}: Tombamento é obrigatório.`);
                    continue;
                }

                if (acao === 'EXCLUIR') {
                    const deleted = await Patrimony.findOneAndDelete({ tagNumber: tombamento });
                    if (deleted) {
                        results.deleted++;
                    } else {
                        results.errors.push(`Linha ${linhaNum}: Patrimônio com tombamento "${tombamento}" não encontrado para exclusão.`);
                    }
                    continue;
                }

                // Data for creation/update
                const nome = normalizedRow['nome'];
                const descricao = normalizedRow['descrição'] || normalizedRow['descricao'];
                const strQuantidade = normalizedRow['quantidade'];
                const nomeSetor = normalizedRow['setor'];
                const status = normalizedRow['status'] || 'Ativo';
                const strDataAquisicao = normalizedRow['data aquisição'] || normalizedRow['data aquisicao'] || normalizedRow['data de aquisição'];
                const strValor = normalizedRow['valor unitário'] || normalizedRow['valor unitario'] || normalizedRow['valor'];
                
                const nomeLocal = normalizedRow['local'];
                const nomeResponsavel = normalizedRow['responsável'] || normalizedRow['responsavel'];
                const classificacao = normalizedRow['classificação'] || normalizedRow['classificacao'] || normalizedRow['classificação contábil'] || '';
                const notaFiscal = normalizedRow['nota fiscal'] || normalizedRow['nf'] || normalizedRow['nota_fiscal'] || '';

                if (!nome || !descricao || !nomeSetor || !strDataAquisicao) {
                    results.errors.push(`Linha ${linhaNum}: Campos obrigatórios faltando para inclusão/atualização.`);
                    continue;
                }

                // Resolver ou criar Setor, Local, e Responsável
                let sectorDoc = await PatrimonySector.findOne({ name: { $regex: new RegExp(`^${escapeRegex(nomeSetor.trim())}$`, 'i') } });
                if (!sectorDoc) {
                    sectorDoc = await PatrimonySector.create({ name: nomeSetor.trim(), isActive: true });
                }

                let locationId = null;
                if (nomeLocal && nomeLocal.trim()) {
                    let locDoc = await PatrimonyLocation.findOne({ name: { $regex: new RegExp(`^${escapeRegex(nomeLocal.trim())}$`, 'i') } });
                    if (!locDoc) {
                        locDoc = await PatrimonyLocation.create({ name: nomeLocal.trim(), isActive: true });
                    }
                    locationId = locDoc._id;
                }

                let responsibleId = null;
                if (nomeResponsavel && nomeResponsavel.trim()) {
                    let respDoc = await PatrimonyResponsible.findOne({ name: { $regex: new RegExp(`^${escapeRegex(nomeResponsavel.trim())}$`, 'i') } });
                    if (!respDoc) {
                        respDoc = await PatrimonyResponsible.create({ name: nomeResponsavel.trim(), isActive: true });
                    }
                    responsibleId = respDoc._id;
                }

                // Aceita AAAA-MM-DD e DD/MM/AAAA
                const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(strDataAquisicao).trim());
                const acquisitionDate = br ? new Date(Date.UTC(+br[3], +br[2] - 1, +br[1], 12)) : new Date(strDataAquisicao);
                const rawValor = String(strValor || '0').trim();
                const value = (rawValor.includes(',') ? parseFloat(rawValor.replace(/\./g, '').replace(',', '.')) : parseFloat(rawValor)) || 0;
                const quantidade = parseInt(strQuantidade) || 1;

                const patrimonyData = {
                    name: String(nome).trim(),
                    description: String(descricao).trim(),
                    tagNumber: tombamento,
                    quantity: Math.max(1, quantidade),
                    sector: sectorDoc._id,
                    location: locationId,
                    responsible: responsibleId,
                    status: ['Ativo', 'Inativo', 'Manutenção', 'Baixado'].includes(status) ? status : 'Ativo',
                    acquisitionDate: isNaN(acquisitionDate.getTime()) ? new Date() : acquisitionDate,
                    value,
                    classification: String(classificacao).trim(),
                    invoiceNumber: String(notaFiscal).trim(),
                };

                await Patrimony.findOneAndUpdate(
                    { tagNumber: tombamento },
                    { $set: patrimonyData },
                    { upsert: true, new: true, runValidators: true }
                );

                results.success++;
            } catch (err) {
                results.errors.push(`Linha ${linhaNum}: Erro - ${err.message}`);
            }
        }

        res.status(200).json({ 
            message: `Processamento concluído. ${results.success} criados/atualizados, ${results.deleted} excluídos.`,
            details: results 
        });
    } catch (error) {
        console.error('Erro na importação CSV:', error);
        res.status(500).json({ message: 'Erro ao processar o arquivo CSV.', error: error.message });
    }
};

module.exports = patrimonyController;
