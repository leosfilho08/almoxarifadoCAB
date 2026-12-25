/**
 * Número sequencial dos pedidos (1, 2, 3...) — fácil de falar no balcão e por telefone,
 * no lugar dos 6 últimos caracteres do _id.
 */
const Counter = require('../models/Counter');

const COUNTER_ID = 'orders';

/** Próximo número (atômico: dois pedidos simultâneos nunca recebem o mesmo número). */
const nextOrderNumber = async () => {
    const c = await Counter.findOneAndUpdate({ _id: COUNTER_ID }, { $inc: { seq: 1 } }, { returnDocument: 'after', upsert: true }).lean();
    return c.seq;
};

/**
 * Plano de numeração para pedidos que ainda não têm número (pedidos antigos ou restaurados):
 * em ordem de criação, continuando depois do maior número já usado.
 * Função pura — testada em tests/orderNumber.test.js.
 */
const planMissingNumbers = (orders, maxExisting = 0) => {
    const sorted = [...orders].sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0) || String(a._id).localeCompare(String(b._id)));
    return sorted.map((o, i) => ({ _id: o._id, number: maxExisting + i + 1 }));
};

/** Numera os pedidos sem número e garante que o contador esteja à frente do maior número existente. */
const syncOrderNumbers = async (Order) => {
    const [top] = await Order.find({ number: { $gt: 0 } }).sort({ number: -1 }).limit(1).select('number').lean();
    let max = top?.number || 0;
    const missing = await Order.find({ $or: [{ number: { $exists: false } }, { number: null }] }).select('_id createdAt').lean();
    if (missing.length) {
        const plan = planMissingNumbers(missing, max);
        for (let i = 0; i < plan.length; i += 500) {
            await Order.bulkWrite(plan.slice(i, i + 500).map((p) => ({ updateOne: { filter: { _id: p._id }, update: { $set: { number: p.number } } } })));
        }
        max = plan[plan.length - 1].number;
    }
    const counter = await Counter.findById(COUNTER_ID).lean();
    if (!counter || counter.seq < max) await Counter.updateOne({ _id: COUNTER_ID }, { $set: { seq: max } }, { upsert: true });
    return missing.length;
};

module.exports = { nextOrderNumber, planMissingNumbers, syncOrderNumbers };
