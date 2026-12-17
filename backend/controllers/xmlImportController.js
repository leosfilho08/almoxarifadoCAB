const { XMLParser } = require('fast-xml-parser');
const Product = require('../models/Product');
const Supplier = require('../models/Supplier');
const { mapUnit } = require('../utils/unitMapping');
const Category = require('../models/Category');
const ProductEntry = require('../models/ProductEntry');
const mongoose = require('mongoose');
const { parseKey, extractKey } = require('../utils/fiscalKey');

const onlyDigits = (v) => String(v || '').replace(/\D/g, '');
const normalizeName = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Lê o texto de um XML de NF-e / NFC-e e devolve o que a tela de revisão precisa
 * (dados da nota, fornecedor reconhecido ou novo, itens reconhecidos ou não, duplicidade).
 * Usada pelo envio de arquivo e pela caixa de notas baixadas da Receita.
 */
const analisarXml = async (xmlData) => {
    const parser = new XMLParser({
        ignoreAttributes: false,
        attributeNamePrefix: "@_"
    });
    const jsonObj = parser.parse(xmlData);

    // Aceita NF-e (modelo 55) e NFC-e / cupom fiscal eletrônico (modelo 65),
    // com ou sem o envelope de processamento (nfeProc)
    const nfeRaw = jsonObj.nfeProc?.NFe || jsonObj.NFe || jsonObj.nfeProc?.NFCe || jsonObj.NFCe;
    const nfe = Array.isArray(nfeRaw) ? nfeRaw[0] : nfeRaw;
    if (!nfe || !nfe.infNFe) {
        throw Object.assign(new Error('Arquivo XML inválido: não é uma NF-e nem um cupom fiscal eletrônico (NFC-e).'), { status: 400 });
    }

    const infNFe = nfe.infNFe;
    const ide = infNFe.ide;
    const emit = infNFe.emit;
    const det = Array.isArray(infNFe.det) ? infNFe.det : [infNFe.det];

    const total = infNFe.total?.ICMSTot || {};
    const accessKey = extractKey(infNFe['@_Id']) || '';
    const documentType = String(ide.mod) === '65' ? 'NFC-e' : 'NF-e';

    // 1. Extração de Dados da Nota / Cupom
    const invoiceData = {
        number: ide.nNF.toString(),
        issueDate: ide.dhEmi || ide.dEmi,
        documentType,
        accessKey,
        series: ide.serie != null ? String(ide.serie) : '',
        totalValue: parseFloat(total.vNF) || undefined,
        discount: parseFloat(total.vDesc) || 0,
        freight: parseFloat(total.vFrete) || 0,
    };

    // 2. Extração e Match de Fornecedor
    const supplierInfo = {
        cnpj: onlyDigits(emit.CNPJ) || String(emit.CNPJ || ''),
        tradeName: emit.xFant ? String(emit.xFant).trim() : '',
        name: emit.xNome,
        contactPerson: 'NF-e Import', // Default
        phone: emit.enderEmit?.fone || 'N/A',
        address: require('../utils/enderecoFornecedor').enderecoDaNfe(emit.enderEmit),   // para o roteiro de compras
        email: 'import@nfe.com' // Placeholder
    };

    // Compara o CNPJ só pelos dígitos (o cadastro pode ter pontuação)
    const cnpjDigits = supplierInfo.cnpj;
    const todosFornecedores = await Supplier.find({}).select('name tradeName cnpj').lean();
    let matchedSupplier = cnpjDigits ? todosFornecedores.find((f) => onlyDigits(f.cnpj) === cnpjDigits) : null;
    // Sem CNPJ igual: procura pelo NOME entre fornecedores cadastrados SEM CNPJ
    // (cadastro feito à mão). Antes, cada XML criava um fornecedor duplicado.
    // Quem já tem outro CNPJ não entra: mesmo nome com CNPJ diferente é outra empresa.
    let porNome = false;
    if (!matchedSupplier) {
        const chave = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        const nomes = [supplierInfo.name, supplierInfo.tradeName].map(chave).filter(Boolean);
        matchedSupplier = todosFornecedores.find((f) => !onlyDigits(f.cnpj) && (nomes.includes(chave(f.name)) || (f.tradeName && nomes.includes(chave(f.tradeName)))));
        porNome = !!matchedSupplier;
    }
    if (matchedSupplier) matchedSupplier = { _id: matchedSupplier._id, name: matchedSupplier.name, porNome };
    
    // 3. Extração e Match de Produtos
    const items = [];
    const apelidosUtil = require('../utils/aliases');
    const ctxApelidos = await apelidosUtil.carregarContexto();
    const inconsistencies = [];

    for (const item of det) {
        const prod = item.prod;
        const mapeada = mapUnit(prod.uCom);   // KG → Quilo (+ fração Grama, 1000)
        const itemData = {
            xmlCode: prod.cProd,
            ean: prod.cEAN !== 'SEM GTIN' ? prod.cEAN : null,
            name: prod.xProd,
            ncm: prod.NCM,
            quantity: parseFloat(prod.qCom),
            price: parseFloat(prod.vUnCom),
            total: parseFloat(prod.vProd),
            unit: mapeada.unit,
            unitFromInvoice: prod.uCom,
            suggestedFractionUnit: mapeada.fractionUnit || '',
            suggestedUnitsPerPack: mapeada.unitsPerPack || 1
        };

        // Tenta encontrar o produto por EAN ou Nome
        // Procura: 1) código de barras  2) nome exato  3) nome sem acentos/maiúsculas
        let matchedProduct = null;
        if (itemData.ean) matchedProduct = await Product.findOne({ isActive: { $ne: false }, barcode: itemData.ean });
        if (!matchedProduct) matchedProduct = await Product.findOne({ isActive: { $ne: false }, name: itemData.name });
        if (!matchedProduct) {
            const alvo = normalizeName(itemData.name);
            const todos = await Product.find({ isActive: { $ne: false } }).select('name aliases').lean();
            // pelo nome OU por um apelido já cadastrado (ex.: a nota diz "pano de chão" e o produto é "saco alvejado")
            const achado = todos.find((p) => normalizeName(p.name) === alvo) || todos.find((p) => (p.aliases || []).some((a) => normalizeName(a) === alvo));
            if (achado) matchedProduct = await Product.findById(achado._id);
        }

        if (matchedProduct) {
            items.push({
                xmlData: itemData,
                matchedProductId: matchedProduct._id,
                matchedProductName: matchedProduct.name,
                suggestedAliases: apelidosUtil.sugerir(matchedProduct.name, ctxApelidos, matchedProduct.aliases || []),
                status: 'matched'
            });
            // Guarda o código de barras no produto (facilita lançar por leitor depois)
            if (itemData.ean && !matchedProduct.barcode) {
                await Product.updateOne({ _id: matchedProduct._id }, { $set: { barcode: itemData.ean } });
            }
        } else {
            // Produto não encontrado - Inconsistência
            items.push({
                xmlData: itemData,
                matchedProductId: null,
                status: 'unmatched',
                suggestedAliases: apelidosUtil.sugerir(itemData.name, ctxApelidos),
                suggestedCategory: await suggestCategoryByNCM(itemData.ncm)
            });
            inconsistencies.push(`Produto "${itemData.name}" não encontrado no sistema.`);
        }
    }

    // Documento já lançado? (evita entrada duplicada)
    const duplicate = accessKey
        ? await ProductEntry.findOne({ accessKey }).select('_id invoiceNumber').lean()
        : (matchedSupplier ? await ProductEntry.findOne({ invoiceNumber: invoiceData.number, supplierId: matchedSupplier._id }).select('_id').lean() : null);

    return {
        invoice: invoiceData,
        duplicate: duplicate ? { id: String(duplicate._id) } : null,
        supplier: {
            info: supplierInfo,
            matchedId: matchedSupplier ? matchedSupplier._id : null,
            status: matchedSupplier ? 'matched' : 'new',
            matchedByName: !!matchedSupplier?.porNome   // o CNPJ da nota será gravado no cadastro
        },
        items,
        hasInconsistencies: inconsistencies.length > 0
    };
};

const xmlImportController = {
    /**
     * @description Parses the XML and returns extracted data with matching status
     */
    parseXML: async (req, res, next) => {
        try {
            if (!req.file) {
                return res.status(400).json({ message: 'Nenhum arquivo enviado.' });
            }

            const resultado = await analisarXml(req.file.buffer.toString());
            res.json(resultado);

        } catch (error) {
            if (error.status) return res.status(error.status).json({ message: error.message });
            console.error('Erro ao processar XML:', error);
            res.status(500).json({ message: 'Erro interno ao processar nota fiscal.', error: error.message });
        }
    },

    /**
     * @description Finalizes the import by creating missing entities and the entry
     */
    finalizeImport: async (req, res, next) => {
        // To be implemented in next step after verification of the flow
        // This will receive the corrected data from the frontend
        try {
            const { invoice, supplier, items, notes, discount } = req.body;

            // "Uso e consumo": confere o setor ANTES de criar fornecedor ou produtos (nada fica pela metade)
            const consumo = await require('../utils/consumoDireto').normalizarConsumo(items, req.body.consumo);

            // 1. Fornecedor
            let supplierId = supplier.id;
            if (!supplierId && supplier.data) {
                const newSupplier = await Supplier.create({
                    ...supplier.data,
                    contactPerson: supplier.data.contactPerson || 'Importado do documento fiscal',
                    phone: supplier.data.phone || 'N/A',
                    email: supplier.data.email || 'sem-email@cab.local',
                });
                supplierId = newSupplier._id;
            } else if (supplierId) {
                // Completa o nome fantasia se ainda não estiver cadastrado
                if (supplier.data?.tradeName) {
                    await Supplier.updateOne({ _id: supplierId, $or: [{ tradeName: '' }, { tradeName: { $exists: false } }] }, { $set: { tradeName: supplier.data.tradeName } });
                }
                // Endereço da nota: só preenche se o cadastro ainda não tem (nunca sobrescreve o que foi digitado)
                if (supplier.data?.address) {
                    await Supplier.updateOne({ _id: supplierId, $or: [{ address: '' }, { address: { $exists: false } }, { address: null }] }, { $set: { address: String(supplier.data.address).slice(0, 300) } });
                }
                // Fornecedor reconhecido pelo nome (cadastro sem CNPJ): grava o CNPJ da nota,
                // para as próximas importações já reconhecerem pelo CNPJ
                if (supplier.data?.cnpj) {
                    await Supplier.updateOne({ _id: supplierId, $or: [{ cnpj: '' }, { cnpj: { $exists: false } }, { cnpj: null }] }, { $set: { cnpj: supplier.data.cnpj } });
                }
            }

            // 2. Produtos e Itens da Entrada
            const entryItems = [];
            for (const item of items) {
                let productId = item.productId;
                if (!productId && item.newProduct) {
                    // Cria novo produto (guardando o código de barras do documento fiscal)
                    const productData = {
                        name: item.newProduct.name,
                        description: item.newProduct.description || item.newProduct.name,
                        category: item.newProduct.categoryId,
                        unit: item.newProduct.unit || 'Unidade',
                        fractionUnit: item.newProduct.fractionUnit || '',
                        unitsPerPack: item.newProduct.unitsPerPack || 1,
                        price: item.price,
                        barcode: item.newProduct.barcode || item.ean || '',
                        aliases: require('../utils/aliases').limparApelidos(item.newProduct.aliases, item.newProduct.name),
                        details: String(item.newProduct.details || '').slice(0, 800),
                        quantity: 0, // Inicia em zero, o bulk incrementa
                        isActive: true,
                        ...(/^[a-f0-9]{24}$/i.test(String(item.storageLocationId || '')) ? { storageLocation: item.storageLocationId } : {}),
                    };
                    const newProd = await Product.create(productData);
                    productId = newProd._id;
                    if (productData.aliases.length) require('../utils/aliases').aprender(productData.name, productData.aliases);
                } else if (productId && Array.isArray(item.addAliases) && item.addAliases.length) {
                    // Produto já cadastrado: soma os apelidos escolhidos na revisão (sem repetir)
                    const existente = await Product.findById(productId).select('name aliases');
                    if (existente) {
                        const novos = require('../utils/aliases').limparApelidos([...(existente.aliases || []), ...item.addAliases], existente.name);
                        await Product.updateOne({ _id: productId }, { $set: { aliases: novos } });
                        require('../utils/aliases').aprender(existente.name, novos);
                    }
                    if (item.ean) await Product.updateOne({ _id: productId, $or: [{ barcode: '' }, { barcode: { $exists: false } }] }, { $set: { barcode: item.ean } });
                } else if (productId && item.ean) {
                    await Product.updateOne({ _id: productId, $or: [{ barcode: '' }, { barcode: { $exists: false } }] }, { $set: { barcode: item.ean } });
                }
                
                entryItems.push({
                    productId,
                    quantity: item.quantity,
                    price: item.price,
                    destino: item.destino === 'consumo' ? 'consumo' : 'estoque',
                    ...(/^[a-f0-9]{24}$/i.test(String(item.storageLocationId || '')) ? { storageLocationId: item.storageLocationId } : {}),
                });
            }

            // 3. Cria a Entrada
            const entryData = {
                ...(consumo ? { consumo } : {}),
                invoiceNumber: invoice.number,
                supplierId,
                issueDate: new Date(invoice.issueDate),
                items: entryItems,
                notes: notes || `Importado de ${invoice.documentType || 'documento fiscal'}`,
                discount: discount || 0,
                documentType: invoice.documentType || 'NF-e',
                accessKey: invoice.accessKey || '',
                totalValue: invoice.totalValue,
                registeredByUserId: req.user.id
            };

            const entry = await ProductEntry.create(entryData);
            await require('../utils/notasFiscais').marcarLancada(invoice.accessKey, entry._id);   // sai da fila de notas novas

            // 4. Atualiza Estoque (Bulk Write)
            const bulkOps = entryItems.map(item => item.destino === 'consumo'
                ? { updateOne: { filter: { _id: item.productId }, update: { $set: { price: item.price } } } }   // consumo direto: só atualiza o preço
                : ({
                updateOne: {
                    filter: { _id: item.productId },
                    update: {
                        $inc: { quantity: item.quantity },
                        $set: { price: item.price }
                    }
                }
            }));

            if (bulkOps.length > 0) {
                await Product.bulkWrite(bulkOps);
            }

            await require('./storageLocationController').atribuirProdutos(entryItems.filter((i) => i.storageLocationId && i.destino !== 'consumo').map((i) => ({ productId: String(i.productId), storageLocationId: String(i.storageLocationId) })));

            const populatedEntry = await ProductEntry.findById(entry._id).populate('supplierId registeredByUserId items.productId');
            res.status(201).json(populatedEntry);

        } catch (error) {
            if (error.statusCode === 400) return res.status(400).json({ message: error.message });
            console.error('Erro ao finalizar importação:', error);
            next(error);
        }
    }
};

/**
 * Suggests a category based on NCM
 * This is a simplified version. A real one would have a mapping table.
 */
async function suggestCategoryByNCM(ncm) {
    // Try to find a category that has this NCM in description or name, or return a default
    // For now, let's just find a "Geral" or the first one.
    const category = await Category.findOne({ $or: [{ name: /Almoxarifado/i }, { name: /Geral/i }] });
    return category ? { id: category._id, name: category.name } : null;
}

/**
 * POST /productEntries/parse-key — lê a chave de acesso (digitada ou colada do QR do cupom)
 * e devolve fornecedor, número, série e tipo do documento para preencher o formulário.
 */
xmlImportController.parseAccessKey = async (req, res, next) => {
    try {
        const parsed = parseKey(req.body?.key || req.body?.url || '');
        if (!parsed.ok) return res.status(400).json({ message: parsed.message });

        const fornecedores = await Supplier.find({}).select('name tradeName cnpj isActive').lean();
        const encontrado = fornecedores.find((f) => onlyDigits(f.cnpj) === parsed.cnpj);
        const jaLancado = await ProductEntry.findOne({ accessKey: parsed.key }).select('_id invoiceNumber issueDate').lean();

        res.json({
            ...parsed,
            supplier: encontrado ? { id: String(encontrado._id), name: encontrado.name, tradeName: encontrado.tradeName || '' } : null,
            duplicate: jaLancado ? { id: String(jaLancado._id), invoiceNumber: jaLancado.invoiceNumber, issueDate: jaLancado.issueDate } : null,
        });
    } catch (error) {
        next(error);
    }
};

/**
 * POST /productEntries/coupon-lookup — itens do cupom fiscal (NFC-e) pela consulta pública da SEFAZ.
 * Entrada: link do QR Code, chave ou texto da página colado. Devolve a mesma conferência da importação de XML.
 */
xmlImportController.lookupCoupon = async (req, res, next) => {
    try {
        const r = await require('../utils/cupomNfce').buscarCupom(req.body?.input, { fetchImpl: req.app?.locals?.fetchCupom });
        if (!r.ok) return res.status(422).json({ message: r.mensagem, motivo: r.motivo, link: r.link || '' });
        const analise = await analisarXml(r.xml);
        res.json({ ...analise, origemCupom: r.origem, cupomCancelado: !!r.cupom.cancelada });
    } catch (error) {
        if (error.status) return res.status(error.status).json({ message: error.message });
        next(error);
    }
};

/** GET /productEntries/by-barcode/:code — produto pelo código de barras (leitor). */
xmlImportController.findByBarcode = async (req, res, next) => {
    try {
        const code = onlyDigits(req.params.code);
        if (!code) return res.status(400).json({ message: 'Código inválido.' });
        const produto = await Product.findOne({ barcode: code, isActive: { $ne: false } })
            .select('name description unit price quantity barcode category').populate('category', 'name').lean();
        if (!produto) return res.status(404).json({ message: 'Nenhum produto cadastrado com este código de barras.' });
        res.json({ ...produto, id: String(produto._id), _id: undefined });
    } catch (error) {
        next(error);
    }
};

xmlImportController.analisarXml = analisarXml;
module.exports = xmlImportController;
