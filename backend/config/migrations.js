/**
 * Normalização de dados vindos de backups ANTIGOS.
 *
 * Executa na inicialização (é rápida e só age no que falta): completa os campos
 * criados na versão 3 em documentos que ainda não os possuem. Sem isso, consultas
 * que comparam esses campos não encontram os registros antigos — foi o que impedia
 * a autorização de pedidos restaurados de backup.
 */
const Product = require('../models/Product');
const Order = require('../models/Order');
const Patrimony = require('../models/Patrimony');
const Sector = require('../models/Sector');
const { syncOrderNumbers } = require('../utils/orderNumber');

const normalizeLegacyData = async () => {
    try {
        const resultados = [];

        const produtos = await Product.updateMany(
            { $or: [{ looseQuantity: { $exists: false } }, { unitsPerPack: { $exists: false } }, { fractionUnit: { $exists: false } }, { isActive: { $exists: false } }] },
            [{
                $set: {
                    looseQuantity: { $ifNull: ['$looseQuantity', 0] },
                    unitsPerPack: { $ifNull: ['$unitsPerPack', 1] },
                    fractionUnit: { $ifNull: ['$fractionUnit', ''] },
                    isActive: { $ifNull: ['$isActive', true] },
                },
            }]
        ).catch(async () => {
            // Bancos sem suporte a "update com pipeline": faz campo a campo
            await Product.updateMany({ looseQuantity: { $exists: false } }, { $set: { looseQuantity: 0 } });
            await Product.updateMany({ unitsPerPack: { $exists: false } }, { $set: { unitsPerPack: 1 } });
            await Product.updateMany({ fractionUnit: { $exists: false } }, { $set: { fractionUnit: '' } });
            await Product.updateMany({ isActive: { $exists: false } }, { $set: { isActive: true } });
            return { modifiedCount: 'ok' };
        });
        if (produtos?.modifiedCount) resultados.push(`produtos: ${produtos.modifiedCount}`);

        const pedidos = await Order.updateMany(
            { 'items.unitType': { $exists: false } },
            { $set: { 'items.$[item].unitType': 'pack' } },
            { arrayFilters: [{ 'item.unitType': { $exists: false } }] }
        ).catch(() => ({ modifiedCount: 0 }));
        if (pedidos?.modifiedCount) resultados.push(`pedidos: ${pedidos.modifiedCount}`);

        const pedidosAtivos = await Order.updateMany({ isActive: { $exists: false } }, { $set: { isActive: true } });
        if (pedidosAtivos?.modifiedCount) resultados.push(`pedidos (ativo): ${pedidosAtivos.modifiedCount}`);

        const bens = await Patrimony.updateMany(
            { $or: [{ classification: { $exists: false } }, { invoiceNumber: { $exists: false } }] },
            { $set: { classification: '', invoiceNumber: '' } }
        ).catch(() => ({ modifiedCount: 0 }));
        if (bens?.modifiedCount) resultados.push(`patrimônios: ${bens.modifiedCount}`);

        // Índice duplicado da auditoria (versão 3.1): impedia a criação do índice que apaga
        // registros com mais de 2 anos. Remove o antigo para o correto ser criado.
        try {
            const AuditLog = require('../models/AuditLog');
            const indices = await AuditLog.collection.indexes();
            const antigo = indices.find((i) => i.name === 'quando_1' && !i.expireAfterSeconds);
            if (antigo) {
                await AuditLog.collection.dropIndex('quando_1');
                await AuditLog.createIndexes();
                resultados.push('índice da auditoria corrigido');
            }
        } catch { /* coleção ainda não existe */ }

        // Pedidos autorizados antes da reserva já tiveram baixa na aprovação
        const antigos = await Order.find({ status: 'Autorizado', stockMode: { $exists: false } }).select('_id authorizedAt createdAt').lean();
        if (antigos.length) {
            await Order.bulkWrite(antigos.map((o) => ({ updateOne: { filter: { _id: o._id }, update: { $set: { stockMode: 'baixa_na_aprovacao', stockReleasedAt: o.authorizedAt || o.createdAt } } } })));
            resultados.push(`pedidos antigos marcados como já baixados: ${antigos.length}`);
        }
        await Product.updateMany({ reservedUnits: { $exists: false } }, { $set: { reservedUnits: 0 } });

        // Setores criados antes do pedido por QR precisam de um código
        const semToken = await Sector.find({ $or: [{ requestToken: { $exists: false } }, { requestToken: '' }, { requestToken: null }] }).select('_id').lean();
        if (semToken.length) {
            await Sector.bulkWrite(semToken.map((s) => ({ updateOne: { filter: { _id: s._id }, update: { $set: { requestToken: Sector.novoToken(), allowPublicRequests: true } } } })));
            resultados.push(`setores com código de QR: ${semToken.length}`);
        }

        // Número sequencial para pedidos antigos/restaurados e contador à frente do maior número
        const numerados = await syncOrderNumbers(Order).catch((e) => { console.warn(`  Aviso ao numerar pedidos: ${e.message}`); return 0; });
        if (numerados) resultados.push(`pedidos numerados: ${numerados}`);

        if (resultados.length) console.log(`✔ Dados de versões anteriores normalizados (${resultados.join(', ')}).`);
    } catch (error) {
        console.warn(`Aviso ao normalizar dados antigos: ${error.message}`);
    }
};

module.exports = { normalizeLegacyData };
