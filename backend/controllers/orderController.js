const mongoose = require('mongoose');
const Order = require('../models/Order');
const Product = require('../models/Product');
const createGenericController = require('./genericController');
const { notifyOrderCreated } = require('../services/orderNotifications');
const { logAudit } = require('../services/auditLogger');

// Cria o controller genérico, populando os campos de referência para retornar dados mais completos
const orderController = createGenericController(Order, 'sectorId createdBy items.productId');

/**
 * Sobrescreve o 'getAll' genérico para filtrar
 * os pedidos com base na função (Role) do utilizador.
 */
orderController.getAll = async (req, res, next) => {
    try {
        const userRole = req.user.role; 
        const userId = req.user.id;

        let filter = { isActive: { $ne: false } }; // Filtro base para itens ativos

        if (userRole === 'Operador') { 
            filter.createdBy = userId;
        }
        
        const documents = await Order.find(filter)
            .sort({ createdAt: -1 })
            .populate('sectorId createdBy items.productId');
        
        res.json(documents);
    } catch (error) {
        next(error);
    }
};

// Sobrescreve o 'create' para associar o usuário logado e popular a resposta
orderController.create = async (req, res, next) => {
    try {
        const orderData = {
            ...req.body,
            createdBy: req.user.id,
        };
        const newOrder = await Order.create(orderData);
        const populatedOrder = await Order.findById(newOrder._id).populate('sectorId createdBy items.productId');
        res.status(201).json(populatedOrder);

        // Notificação por e-mail roda depois da resposta, sem await: nunca deve
        // atrasar ou quebrar a criação do pedido (a função já trata seus próprios erros).
        notifyOrderCreated(populatedOrder);
        logAudit({ req, action: 'order.create', entity: 'Order', entityId: newOrder._id, details: { sectorId: orderData.sectorId, itemCount: orderData.items?.length } });
    } catch (error) {
        next(error);
    }
};

orderController.updateStatus = async (req, res, next) => {
    try {
        const { id: orderId } = req.params;
        const { status, effectiveDate } = req.body;

        // Mudanças de status que não autorizam (ex: "Negado") não mexem em
        // estoque, então não precisam de proteção contra concorrência.
        if (status !== 'Autorizado') {
            const order = await Order.findByIdAndUpdate(orderId, { status }, { new: true, runValidators: true })
                .populate('sectorId createdBy items.productId');
            if (!order) {
                return res.status(404).json({ message: 'Pedido não encontrado.' });
            }
            res.json(order);
            logAudit({ req, action: 'order.status_change', entity: 'Order', entityId: orderId, details: { status } });
            return;
        }

        // effectiveDate permite corrigir retroativamente a data de referência do
        // gasto/consumo (ex: material retirado presencialmente numa semana e só
        // autorizado no sistema na semana seguinte) — sem isso, relatórios e o
        // dashboard de gastos semanais atribuiriam o consumo à semana errada.
        // Por padrão (campo omitido) usa o momento da autorização, como antes.
        const resolvedEffectiveDate = effectiveDate ? new Date(effectiveDate) : new Date();

        // Reivindica a transição Pendente -> Autorizado de forma atômica: se duas
        // requisições chegarem ao mesmo tempo para o mesmo pedido, só uma consegue
        // o "match" no filtro (status ainda Pendente) e prossegue para debitar o estoque.
        const claimedOrder = await Order.findOneAndUpdate(
            { _id: orderId, status: 'Pendente' },
            { $set: { status: 'Autorizado', authorizedAt: new Date(), effectiveDate: resolvedEffectiveDate } },
            { new: false } // retorna o documento como estava antes (itens originais)
        );

        if (!claimedOrder) {
            const existing = await Order.findById(orderId);
            if (!existing) {
                return res.status(404).json({ message: 'Pedido não encontrado.' });
            }
            return res.status(409).json({ message: 'Este pedido já foi processado (autorizado, negado ou está sendo processado por outra requisição).' });
        }

        // Debita o estoque item a item com update atômico condicional
        // (só decrementa se ainda houver quantidade suficiente naquele instante).
        const decremented = [];
        let insufficientProductId = null;

        for (const item of claimedOrder.items) {
            const updatedProduct = await Product.findOneAndUpdate(
                { _id: item.productId, quantity: { $gte: item.quantity } },
                { $inc: { quantity: -item.quantity } }
            );
            if (!updatedProduct) {
                insufficientProductId = item.productId;
                break;
            }
            decremented.push(item);
        }

        if (insufficientProductId) {
            // MongoDB standalone não suporta transação multi-documento: compensa
            // manualmente o que já foi debitado e devolve o pedido para Pendente.
            await Promise.all(decremented.map((item) =>
                Product.updateOne({ _id: item.productId }, { $inc: { quantity: item.quantity } })
            ));
            await Order.updateOne(
                { _id: orderId },
                { $set: { status: 'Pendente' }, $unset: { authorizedAt: '', effectiveDate: '' } }
            );

            const product = await Product.findById(insufficientProductId);
            return res.status(400).json({ message: `Estoque insuficiente para o produto: ${product?.name || 'ID desconhecido'}` });
        }

        const populatedOrder = await Order.findById(orderId).populate('sectorId createdBy items.productId');
        res.json(populatedOrder);
        logAudit({ req, action: 'order.authorize', entity: 'Order', entityId: orderId, details: { itemsDebited: decremented.length } });

    } catch (error) {
        console.error("Erro na atualização do status do pedido:", error);
        next(error);
    }
};

// Corrige a data de referência (effectiveDate) de um pedido JÁ autorizado —
// não mexe em estoque nem em itens, só na data usada pelos relatórios e pelo
// dashboard de gastos semanais. Útil quando o admin esqueceu de ajustar no
// momento da autorização ou registrou a data errada.
orderController.updateEffectiveDate = async (req, res, next) => {
    try {
        const { id: orderId } = req.params;
        const { effectiveDate } = req.body;

        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({ message: 'Pedido não encontrado.' });
        }
        if (order.status !== 'Autorizado') {
            return res.status(400).json({ message: 'Só é possível ajustar a data de referência de pedidos já autorizados.' });
        }

        const previousEffectiveDate = order.effectiveDate;
        order.effectiveDate = new Date(effectiveDate);
        await order.save();

        const populatedOrder = await Order.findById(orderId).populate('sectorId createdBy items.productId');
        res.json(populatedOrder);
        logAudit({
            req,
            action: 'order.effective_date_update',
            entity: 'Order',
            entityId: orderId,
            details: { from: previousEffectiveDate, to: order.effectiveDate },
        });
    } catch (error) {
        next(error);
    }
};

orderController.updateItems = async (req, res, next) => {
    try {
        const { id: orderId } = req.params;
        const { items } = req.body;

        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({ message: 'Pedido não encontrado.' });
        }

        if (order.status !== 'Pendente') {
            return res.status(400).json({ message: 'Apenas pedidos pendentes podem ter seus itens editados.' });
        }

        order.items = items;
        await order.save();

        const populatedOrder = await Order.findById(order._id).populate('sectorId createdBy items.productId');
        res.json(populatedOrder);
        logAudit({ req, action: 'order.items_update', entity: 'Order', entityId: orderId, details: { itemCount: items?.length } });
    } catch (error) {
        next(error);
    }
};

module.exports = orderController;