const mongoose = require('mongoose');
const Order = require('../models/Order');
const Product = require('../models/Product');
const createGenericController = require('./genericController');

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
    } catch (error) {
        next(error);
    }
};

orderController.updateStatus = async (req, res, next) => {
    try {
        const { id: orderId } = req.params; 
        const { status } = req.body;

        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({ message: 'Pedido não encontrado.' });
        }

        if (status === 'Autorizado' && order.status === 'Pendente') {
            order.authorizedAt = new Date();
            for (const item of order.items) {
                const product = await Product.findById(item.productId);
                if (!product || product.quantity < item.quantity) {
                    return res.status(400).json({ message: `Estoque insuficiente para o produto: ${product?.name || 'ID desconhecido'}` });
                }
                
                await Product.updateOne(
                    { _id: item.productId },
                    { $inc: { quantity: -item.quantity } }
                );
            }
        }

        order.status = status;
        await order.save(); 

        const populatedOrder = await Order.findById(orderId).populate('sectorId createdBy items.productId');
        res.json(populatedOrder);

    } catch (error) {
        console.error("Erro na atualização do status do pedido:", error);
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
    } catch (error) {
        next(error);
    }
};

module.exports = orderController;