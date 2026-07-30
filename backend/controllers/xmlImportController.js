const { XMLParser } = require('fast-xml-parser');
const Product = require('../models/Product');
const Supplier = require('../models/Supplier');
const Category = require('../models/Category');
const ProductEntry = require('../models/ProductEntry');
const mongoose = require('mongoose');

const xmlImportController = {
    /**
     * @description Parses the XML and returns extracted data with matching status
     */
    parseXML: async (req, res, next) => {
        try {
            if (!req.file) {
                return res.status(400).json({ message: 'Nenhum arquivo enviado.' });
            }

            const xmlData = req.file.buffer.toString();
            const parser = new XMLParser({
                ignoreAttributes: false,
                attributeNamePrefix: "@_",
                // Sem isso, o parser converte qualquer texto numérico (CNPJ,
                // CEP, código de produto) para Number automaticamente — e no
                // processo derruba zeros à esquerda, corrompendo o valor (ex:
                // CNPJ "01234567000199" virava 1234567000199). Os campos que
                // realmente precisam ser número (quantidade, preço) já são
                // convertidos explicitamente com parseFloat mais abaixo.
                parseTagValue: false
            });
            const jsonObj = parser.parse(xmlData);

            // NFe can be inside nfeProc or root NFe
            const nfe = jsonObj.nfeProc ? jsonObj.nfeProc.NFe : jsonObj.NFe;
            if (!nfe || !nfe.infNFe) {
                return res.status(400).json({ message: 'Arquivo XML inválido ou não é uma NF-e reconhecida.' });
            }

            const infNFe = nfe.infNFe;
            const ide = infNFe.ide;
            const emit = infNFe.emit;
            const det = Array.isArray(infNFe.det) ? infNFe.det : [infNFe.det];

            // 1. Extração de Dados da Nota
            const invoiceData = {
                number: ide.nNF.toString(),
                issueDate: ide.dhEmi || ide.dEmi,
            };

            // 2. Extração e Match de Fornecedor
            const supplierInfo = {
                cnpj: emit.CNPJ,
                name: emit.xNome,
                contactPerson: 'NF-e Import', // Default
                phone: emit.enderEmit?.fone || 'N/A',
                email: 'import@nfe.com' // Placeholder
            };

            let matchedSupplier = await Supplier.findOne({ cnpj: supplierInfo.cnpj });
            
            // 3. Extração e Match de Produtos
            const items = [];
            const inconsistencies = [];

            for (const item of det) {
                const prod = item.prod;
                const itemData = {
                    xmlCode: prod.cProd,
                    ean: prod.cEAN !== 'SEM GTIN' ? prod.cEAN : null,
                    name: prod.xProd,
                    ncm: prod.NCM,
                    quantity: parseFloat(prod.qCom),
                    price: parseFloat(prod.vUnCom),
                    total: parseFloat(prod.vProd),
                    unit: prod.uCom
                };

                // Tenta encontrar o produto por EAN ou Nome
                let matchedProduct = null;
                if (itemData.ean) {
                    // Nota: O model Product atual não tem campo EAN explícito, 
                    // vamos buscar por nome ou descrição se não tivermos EAN no banco.
                    // Idealmente adicionaríamos EAN ao Product futuramente.
                    matchedProduct = await Product.findOne({ isActive: true, $or: [{ name: itemData.name }, { description: { $regex: itemData.ean, $options: 'i' } }] });
                } else {
                    matchedProduct = await Product.findOne({ isActive: true, name: itemData.name });
                }

                if (matchedProduct) {
                    items.push({
                        xmlData: itemData,
                        matchedProductId: matchedProduct._id,
                        matchedProductName: matchedProduct.name,
                        status: 'matched'
                    });
                } else {
                    // Produto não encontrado - Inconsistência
                    items.push({
                        xmlData: itemData,
                        matchedProductId: null,
                        status: 'unmatched',
                        suggestedCategory: await suggestCategoryByNCM(itemData.ncm)
                    });
                    inconsistencies.push(`Produto "${itemData.name}" não encontrado no sistema.`);
                }
            }

            res.json({
                invoice: invoiceData,
                supplier: {
                    info: supplierInfo,
                    matchedId: matchedSupplier ? matchedSupplier._id : null,
                    status: matchedSupplier ? 'matched' : 'new'
                },
                items,
                hasInconsistencies: inconsistencies.length > 0
            });

        } catch (error) {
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

            // 1. Fornecedor
            let supplierId = supplier.id;
            if (!supplierId && supplier.data) {
                const newSupplier = await Supplier.create(supplier.data);
                supplierId = newSupplier._id;
            }

            // 2. Produtos e Itens da Entrada
            const entryItems = [];
            for (const item of items) {
                let productId = item.productId;
                if (!productId && item.newProduct) {
                    // Cria novo produto
                    const productData = {
                        name: item.newProduct.name,
                        description: item.newProduct.description || 'Importado via NF-e',
                        category: item.newProduct.categoryId,
                        unit: item.newProduct.unit || 'UN',
                        price: item.price,
                        quantity: 0, // Inicia em zero, o bulk incrementa
                        isActive: true
                    };
                    const newProd = await Product.create(productData);
                    productId = newProd._id;
                }
                
                entryItems.push({
                    productId,
                    quantity: item.quantity,
                    price: item.price
                });
            }

            // 3. Cria a Entrada
            const entryData = {
                invoiceNumber: invoice.number,
                supplierId,
                issueDate: new Date(invoice.issueDate),
                items: entryItems,
                notes: notes || 'Importação Digital de NF-e',
                discount: discount || 0,
                registeredByUserId: req.user.id
            };

            const entry = await ProductEntry.create(entryData);

            // 4. Atualiza Estoque (Bulk Write)
            const bulkOps = entryItems.map(item => ({
                updateOne: {
                    filter: { _id: item.productId },
                    update: {
                        $inc: { quantity: item.quantity },
                        $set: { price: item.price }
                    }
                }
            }));

            if (bulkOps.length > 0) {
                try {
                    await Product.bulkWrite(bulkOps);
                } catch (bulkError) {
                    // MongoDB standalone não suporta transação multi-documento entre
                    // ProductEntry e Product: se o incremento de estoque falhar,
                    // desfaz a entrada já criada para não deixar o sistema inconsistente.
                    await ProductEntry.findByIdAndDelete(entry._id);
                    throw bulkError;
                }
            }

            const populatedEntry = await ProductEntry.findById(entry._id).populate('supplierId registeredByUserId items.productId');
            res.status(201).json(populatedEntry);

        } catch (error) {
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

module.exports = xmlImportController;
