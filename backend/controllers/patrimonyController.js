const Patrimony = require('../models/Patrimony');
const PatrimonySector = require('../models/PatrimonySector');
const PatrimonyLocation = require('../models/PatrimonyLocation');
const PatrimonyResponsible = require('../models/PatrimonyResponsible');
const User = require('../models/User');
const createGenericController = require('./genericController');
const { logAudit } = require('../services/auditLogger');
const csv = require('csv-parser');
const { Readable } = require('stream');

const POPULATE_OPTIONS = ['sector', 'location', 'responsible'];
const baseController = createGenericController(Patrimony, POPULATE_OPTIONS);

// Admin não tem restrição de setor. Operador só pode criar/editar/excluir
// patrimônios do setor ao qual está vinculado (User.patrimonySector).
// Retorno: null = sem restrição (Admin); undefined = Operador sem setor
// vinculado (deve ser bloqueado); string = id do setor do Operador.
const getOperatorSectorId = async (req) => {
    if (req.user.role === 'Admin') return null;
    const actingUser = await User.findById(req.user.id);
    return actingUser && actingUser.patrimonySector ? actingUser.patrimonySector.toString() : undefined;
};

const patrimonyController = {
    ...baseController,

    create: async (req, res, next) => {
        try {
            const sectorId = await getOperatorSectorId(req);
            if (sectorId === undefined) {
                return res.status(403).json({ message: 'Você não está vinculado a nenhum setor de patrimônio. Contate um administrador.' });
            }
            if (sectorId !== null && req.body.sector !== sectorId) {
                return res.status(403).json({ message: 'Você só pode cadastrar patrimônios no seu próprio setor.' });
            }
            const document = await Patrimony.create(req.body);
            await document.populate(POPULATE_OPTIONS);
            res.status(201).json(document);
            logAudit({ req, action: 'patrimony.create', entity: 'Patrimony', entityId: document._id });
        } catch (error) {
            next(error);
        }
    },

    update: async (req, res, next) => {
        try {
            const existing = await Patrimony.findById(req.params.id);
            if (!existing) {
                return res.status(404).json({ message: 'Documento não encontrado.' });
            }
            const sectorId = await getOperatorSectorId(req);
            if (sectorId === undefined) {
                return res.status(403).json({ message: 'Você não está vinculado a nenhum setor de patrimônio. Contate um administrador.' });
            }
            if (sectorId !== null) {
                if (existing.sector.toString() !== sectorId) {
                    return res.status(403).json({ message: 'Você só pode editar patrimônios do seu próprio setor.' });
                }
                if (req.body.sector !== sectorId) {
                    return res.status(403).json({ message: 'Você não pode mover este patrimônio para outro setor.' });
                }
            }
            const document = await Patrimony.findByIdAndUpdate(req.params.id, req.body, {
                new: true,
                runValidators: true,
            }).populate(POPULATE_OPTIONS);
            res.json(document);
            logAudit({ req, action: 'patrimony.update', entity: 'Patrimony', entityId: document._id });
        } catch (error) {
            next(error);
        }
    },

    remove: async (req, res, next) => {
        try {
            const existing = await Patrimony.findById(req.params.id);
            if (!existing) {
                return res.status(404).json({ message: 'Documento não encontrado.' });
            }
            const sectorId = await getOperatorSectorId(req);
            if (sectorId === undefined) {
                return res.status(403).json({ message: 'Você não está vinculado a nenhum setor de patrimônio. Contate um administrador.' });
            }
            if (sectorId !== null && existing.sector.toString() !== sectorId) {
                return res.status(403).json({ message: 'Você só pode excluir patrimônios do seu próprio setor.' });
            }
            await Patrimony.findByIdAndDelete(req.params.id);
            res.status(204).send();
            logAudit({ req, action: 'patrimony.delete', entity: 'Patrimony', entityId: existing._id });
        } catch (error) {
            next(error);
        }
    },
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

                if (!nome || !descricao || !nomeSetor || !strDataAquisicao) {
                    results.errors.push(`Linha ${linhaNum}: Campos obrigatórios faltando para inclusão/atualização.`);
                    continue;
                }

                const VALID_STATUSES = ['Ativo', 'Inativo', 'Manutenção', 'Baixado'];
                if (normalizedRow['status'] && !VALID_STATUSES.includes(normalizedRow['status'].trim())) {
                    results.errors.push(`Linha ${linhaNum}: Status inválido ("${normalizedRow['status']}"). Use um de: ${VALID_STATUSES.join(', ')}.`);
                    continue;
                }

                // Resolver ou criar Setor, Local, e Responsável
                let sectorDoc = await PatrimonySector.findOne({ name: { $regex: new RegExp(`^${nomeSetor.trim()}$`, 'i') } });
                if (!sectorDoc) {
                    sectorDoc = await PatrimonySector.create({ name: nomeSetor.trim(), isActive: true });
                }

                let locationId = null;
                if (nomeLocal && nomeLocal.trim()) {
                    let locDoc = await PatrimonyLocation.findOne({ name: { $regex: new RegExp(`^${nomeLocal.trim()}$`, 'i') } });
                    if (!locDoc) {
                        locDoc = await PatrimonyLocation.create({ name: nomeLocal.trim(), isActive: true });
                    }
                    locationId = locDoc._id;
                }

                let responsibleId = null;
                if (nomeResponsavel && nomeResponsavel.trim()) {
                    let respDoc = await PatrimonyResponsible.findOne({ name: { $regex: new RegExp(`^${nomeResponsavel.trim()}$`, 'i') } });
                    if (!respDoc) {
                        respDoc = await PatrimonyResponsible.create({ name: nomeResponsavel.trim(), isActive: true });
                    }
                    responsibleId = respDoc._id;
                }

                // Aceita tanto AAAA-MM-DD quanto DD/MM/AAAA (formato comum em
                // planilhas brasileiras) e rejeita qualquer outra coisa em vez
                // de silenciosamente gravar a data de hoje.
                const brDateMatch = String(strDataAquisicao).trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
                const acquisitionDate = brDateMatch
                    ? new Date(`${brDateMatch[3]}-${brDateMatch[2]}-${brDateMatch[1]}`)
                    : new Date(strDataAquisicao);

                if (isNaN(acquisitionDate.getTime())) {
                    results.errors.push(`Linha ${linhaNum}: Data de aquisição inválida ("${strDataAquisicao}"). Use AAAA-MM-DD ou DD/MM/AAAA.`);
                    continue;
                }

                let value = 0;
                if (strValor !== undefined && String(strValor).trim() !== '') {
                    const parsedValue = parseFloat(String(strValor).replace(',', '.'));
                    if (isNaN(parsedValue) || parsedValue < 0) {
                        results.errors.push(`Linha ${linhaNum}: Valor unitário inválido ("${strValor}").`);
                        continue;
                    }
                    value = parsedValue;
                }

                let quantidade = 1;
                if (strQuantidade !== undefined && String(strQuantidade).trim() !== '') {
                    const parsedQuantidade = parseInt(strQuantidade, 10);
                    if (isNaN(parsedQuantidade) || parsedQuantidade < 1) {
                        results.errors.push(`Linha ${linhaNum}: Quantidade inválida ("${strQuantidade}").`);
                        continue;
                    }
                    quantidade = parsedQuantidade;
                }

                const patrimonyData = {
                    name: String(nome).trim(),
                    description: String(descricao).trim(),
                    tagNumber: tombamento,
                    quantity: quantidade,
                    sector: sectorDoc._id,
                    location: locationId,
                    responsible: responsibleId,
                    status: ['Ativo', 'Inativo', 'Manutenção', 'Baixado'].includes(status) ? status : 'Ativo',
                    acquisitionDate,
                    value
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
