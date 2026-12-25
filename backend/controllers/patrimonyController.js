const Patrimony = require('../models/Patrimony');
const PatrimonySector = require('../models/PatrimonySector');
const PatrimonyLocation = require('../models/PatrimonyLocation');
const PatrimonyResponsible = require('../models/PatrimonyResponsible');
const createGenericController = require('./genericController');
const csv = require('csv-parser');
const { Readable } = require('stream');
const toClient = require('../utils/toClient');

const PatrimonyEvent = require('../models/PatrimonyEvent');
const hist = require('../utils/patrimonyHistory');
const fotos = require('../utils/productPhotos');
const { registrarAuditoria } = require('../utils/audit');

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Inicializa o controlador genérico para Patrimônio
const PATRIMONY_POPULATE = [
    { path: 'sector', select: 'name' },
    { path: 'location', select: 'name' },
    { path: 'responsible', select: 'name email phone' },
];
const patrimonyController = createGenericController(Patrimony, PATRIMONY_POPULATE);

/**
 * Envolve o cadastro/edição/exclusão genéricos para gravar o histórico do bem.
 * Mantém o comportamento original (validação, auditoria, resposta) e só observa o resultado.
 */
const comHistorico = (handler, modo) => async (req, res, next) => {
    const antes = modo === 'create' ? null : await hist.fotografar(req.params.id).catch(() => null);
    const jsonOriginal = res.json.bind(res);
    res.json = (doc) => {
        if (doc && doc._id && modo !== 'remove') {
            hist.fotografar(doc._id).then((depois) => hist.registrarMudancas(req, antes, depois)).catch(() => undefined);
        }
        return jsonOriginal(doc);
    };
    if (modo === 'remove') {
        const statusOriginal = res.status.bind(res);
        res.status = (c) => { if (c === 204 && antes) { hist.registrarEvento(req, antes._id, { type: 'edicao', description: 'Bem excluído do cadastro', tagNumber: antes.tagNumber }); if (antes.photo?.url) fotos.apagarArquivos(antes.photo); } return statusOriginal(c); };
    }
    return handler(req, res, next);
};
patrimonyController.create = comHistorico(patrimonyController.create, 'create');
patrimonyController.update = comHistorico(patrimonyController.update, 'update');
patrimonyController.remove = comHistorico(patrimonyController.remove, 'remove');

/** O usuário pode ver/usar este bem? Gestão sempre; os demais só se o bem é de um setor deles. */
const podeAcessarBem = async (req, bem) => {
    const { can, PERMISSIONS } = require('../config/permissions');
    if (can(req.user, PERMISSIONS.PATRIMONY_WRITE)) return true;
    const { setoresDoUsuario } = require('./patrimonyMovementController');
    return (await setoresDoUsuario(req.user)).includes(String(bem.sector?._id || bem.sector));
};
patrimonyController.podeAcessarBem = podeAcessarBem;

/** GET /patrimony/:id/history — linha do tempo do bem. */
patrimonyController.history = async (req, res, next) => {
    try {
        const bem = await Patrimony.findById(req.params.id).select('sector tagNumber').lean();
        if (!bem) return res.status(404).json({ message: 'Bem não encontrado.' });
        if (!(await podeAcessarBem(req, bem))) return res.status(403).json({ message: 'Este bem não pertence a um setor sob sua responsabilidade.' });
        const eventos = await PatrimonyEvent.find({ patrimonyId: bem._id }).sort({ createdAt: -1 }).limit(300).lean();
        res.json(toClient(eventos));
    } catch (e) { next(e); }
};

/** POST /patrimony/:id/photo — foto e miniatura já processadas no navegador. */
patrimonyController.uploadPhoto = async (req, res, next) => {
    try {
        const bem = await Patrimony.findById(req.params.id);
        if (!bem) return res.status(404).json({ message: 'Bem não encontrado.' });
        const foto = req.files?.photo?.[0]; const mini = req.files?.thumb?.[0];
        if (!foto || !mini) return res.status(400).json({ message: 'Envie a foto e a miniatura.' });
        const nova = fotos.gravarFoto(bem._id, foto, mini, req.body?.source);
        const anterior = bem.photo?.url ? { ...(bem.photo.toObject?.() || bem.photo) } : null;
        bem.photo = nova; await bem.save();
        if (anterior) fotos.apagarArquivos(anterior);
        hist.registrarEvento(req, bem._id, { type: 'foto', description: anterior ? 'Foto do bem trocada' : 'Foto do bem adicionada', tagNumber: bem.tagNumber });
        registrarAuditoria(req, { acao: anterior ? 'trocar_foto' : 'adicionar_foto', entidade: 'patrimônio', entidadeId: bem._id, descricao: `${anterior ? 'Trocou' : 'Adicionou'} a foto do bem ${bem.tagNumber}` });
        res.json({ photo: nova });
    } catch (error) {
        if (error.statusCode) return res.status(error.statusCode).json({ message: error.message });
        next(error);
    }
};

/** DELETE /patrimony/:id/photo */
patrimonyController.removePhoto = async (req, res, next) => {
    try {
        const bem = await Patrimony.findById(req.params.id);
        if (!bem) return res.status(404).json({ message: 'Bem não encontrado.' });
        if (bem.photo?.url) fotos.apagarArquivos(bem.photo);
        bem.photo = { url: '', thumbUrl: '', source: '' }; await bem.save();
        hist.registrarEvento(req, bem._id, { type: 'foto', description: 'Foto do bem excluída', tagNumber: bem.tagNumber });
        res.json({ photo: null });
    } catch (error) { next(error); }
};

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

/**
 * POST /patrimony/labels-printed — registra que as etiquetas destes bens foram impressas.
 * Serve para separar "etiquetas ainda por imprimir" das já coladas. Não altera nenhum outro dado do bem.
 */
patrimonyController.markLabelsPrinted = async (req, res, next) => {
    try {
        const mongoose = require('mongoose');
        const ids = [...new Set((Array.isArray(req.body?.ids) ? req.body.ids : []).map(String))].filter((id) => mongoose.isValidObjectId(id));
        if (!ids.length) return res.status(400).json({ message: 'Informe ao menos um bem.' });
        if (ids.length > 3000) return res.status(400).json({ message: 'Máximo de 3000 bens por vez.' });
        const r = await Patrimony.updateMany({ _id: { $in: ids } }, { $set: { labelPrintedAt: new Date() } }, { timestamps: false });
        require('../utils/audit').registrarAuditoria(req, { acao: 'etiquetas', entidade: 'patrimonio', descricao: `Marcou ${ids.length} etiqueta(s) de patrimônio como impressas` });
        res.json({ updated: r.modifiedCount ?? r.nModified ?? ids.length });
    } catch (error) { next(error); }
};

/** GET /patrimony/mine — bens dos setores sob responsabilidade do usuário logado (gestão vê todos). */
patrimonyController.mine = async (req, res, next) => {
    try {
        const { can, PERMISSIONS } = require('../config/permissions');
        const { setoresDoUsuario } = require('./patrimonyMovementController');
        const meus = await setoresDoUsuario(req.user);
        const filtro = { isActive: { $ne: false }, ...(can(req.user, PERMISSIONS.PATRIMONY_WRITE) ? {} : { sector: { $in: meus } }) };
        const [docs, setores, locais] = await Promise.all([
            Patrimony.find(filtro).populate(PATRIMONY_POPULATE).lean(),
            PatrimonySector.find({ isActive: { $ne: false } }).sort({ name: 1 }).lean(),
            PatrimonyLocation.find({ isActive: { $ne: false } }).sort({ name: 1 }).lean(),
        ]);
        const collator = new Intl.Collator('pt-BR', { numeric: true });
        docs.sort((a, b) => collator.compare(String(a.tagNumber), String(b.tagNumber)));
        // valores financeiros não são necessários para quem só movimenta bens
        if (!can(req.user, PERMISSIONS.PATRIMONY_WRITE)) docs.forEach((d) => { delete d.value; });
        // tudo numa chamada só (o celular carrega mais rápido); "meusSetores" diz quais setores são do usuário
        res.json({ bens: toClient(docs), meusSetores: meus, setores: toClient(setores), locais: toClient(locais) });
    } catch (error) { next(error); }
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
                    acquisitionDate: isNaN(acquisitionDate.getTime()) ? new Date() : acquisitionDate,
                    value,
                    classification: String(classificacao).trim(),
                    invoiceNumber: String(notaFiscal).trim(),
                };

                // Colunas em branco NÃO apagam o que já está no sistema: reimportar a planilha
                // não desfaz movimentações, responsáveis nem baixas já registradas.
                const garantia = String(normalizedRow['garantia'] || normalizedRow['garantia até'] || '').trim();
                if (garantia) {
                    const g = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(garantia);
                    const fim = g ? new Date(Date.UTC(+g[3], +g[2] - 1, +g[1], 12)) : new Date(garantia);
                    if (!isNaN(fim.getTime())) patrimonyData.warrantyUntil = fim;
                }
                if (locationId) patrimonyData.location = locationId;
                if (responsibleId) patrimonyData.responsible = responsibleId;
                const statusInformado = String(normalizedRow['status'] || '').trim();
                if (['Ativo', 'Inativo', 'Manutenção', 'Baixado'].includes(statusInformado)) patrimonyData.status = statusInformado;

                const jaExiste = await Patrimony.findOne({ tagNumber: tombamento }).select('_id').lean();
                // INCLUIR em bem que já existe atualiza só os dados cadastrais (nome, descrição, valor, nota, classificação...).
                // Onde o bem está, quem responde por ele e a situação são mantidos — são mudados no sistema, com histórico.
                // Para forçar local/setor/responsável/situação pela planilha, use a ação ATUALIZAR.
                if (jaExiste && acao !== 'ATUALIZAR') { delete patrimonyData.sector; delete patrimonyData.location; delete patrimonyData.responsible; delete patrimonyData.status; }
                const antesDoBem = jaExiste ? await hist.fotografar(jaExiste._id) : null;
                const gravado = await Patrimony.findOneAndUpdate(
                    { tagNumber: tombamento },
                    { $set: patrimonyData },
                    { upsert: true, returnDocument: 'after', runValidators: true }
                );
                hist.fotografar(gravado._id).then((depois) => hist.registrarMudancas(req, antesDoBem, depois)).catch(() => undefined);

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
