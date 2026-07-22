require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('./backend/config/db');

// Models
const User = require('./backend/models/User');
const Order = require('./backend/models/Order');
const Product = require('./backend/models/Product');
const Sector = require('./backend/models/Sector');
const ProductEntry = require('./backend/models/ProductEntry');

const bcryptHashRegex = /^\$2[aby]?\$\d{2}\$[./A-Za-z0-9]{53}$/;

(async () => {
  try {
    await connectDB();
    console.log('🔗 Conectado ao DB');

    // 1️⃣ Usuários
    const users = await User.find();
    const duplicateUsernames = users.reduce((acc, u) => {
      acc[u.username] = (acc[u.username] || 0) + 1;
      return acc;
    }, {});
    const dupList = Object.entries(duplicateUsernames).filter(([, c]) => c > 1);
    if (dupList.length) {
      console.warn('⚠️ Usuários duplicados por username:', dupList.map(([u]) => u));
    }
    const plainPasswordUsers = users.filter(u => !bcryptHashRegex.test(u.password));
    if (plainPasswordUsers.length) {
      console.warn('⚠️ Usuários com senhas não hash:', plainPasswordUsers.map(u => u.username));
    }

    // 2️⃣ Setores
    const sectors = await Sector.find();
    const sectorIds = new Set(sectors.map(s => s._id.toString()));

    // 3️⃣ Produtos
    const products = await Product.find();
    const productIds = new Set(products.map(p => p._id.toString()));

    // 4️⃣ Pedidos
    const orders = await Order.find();
    const invalidOrders = [];
    for (const o of orders) {
      if (!users.find(u => u._id.equals(o.createdBy))) {
        invalidOrders.push({ id: o._id, issue: 'createdBy inexistente' });
      }
      if (!sectorIds.has(o.sectorId.toString())) {
        invalidOrders.push({ id: o._id, issue: 'sectorId inexistente' });
      }
      for (const item of o.items) {
        if (!productIds.has(item.productId.toString())) {
          invalidOrders.push({ id: o._id, issue: 'productId inexistente', item: item._id });
        }
      }
    }
    if (invalidOrders.length) {
      console.warn('⚠️ Pedidos com referências inválidas:', invalidOrders);
    }

    // 5️⃣ Entradas de Produto
    const entries = await ProductEntry.find();
    const invalidEntries = [];
    for (const e of entries) {
      if (!users.find(u => u._id.equals(e.createdBy))) {
        invalidEntries.push({ id: e._id, issue: 'createdBy inexistente' });
      }
      if (!productIds.has(e.productId.toString())) {
        invalidEntries.push({ id: e._id, issue: 'productId inexistente' });
      }
    }
    if (invalidEntries.length) {
      console.warn('⚠️ Entradas de produto com referências inválidas:', invalidEntries);
    }

    console.log('✅ Validação concluída');
    process.exit(0);
  } catch (err) {
    console.error('❌ Erro na validação:', err);
    process.exit(1);
  }
})();
