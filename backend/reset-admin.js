require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const connectDB = require('./config/db');
const User = require('./models/User');

(async () => {
  try {
    await connectDB();
    
    // Busca o admin com a senha incluída
    const admin = await User.findOne({ username: 'admin' }).select('+password');
    
    if (!admin) {
      console.log('Admin não encontrado, criando...');
      // User.create dispara o pre-save hook que faz o hash automaticamente
      await User.create({ name: 'Administrador', username: 'admin', password: 'admin', role: 'Admin' });
      console.log('✅ Admin criado com senha "admin"');
    } else {
      console.log('Admin encontrado. Senha atual (primeiros 10 chars):', admin.password ? admin.password.slice(0, 10) : 'VAZIO');
      
      // Gera hash manualmente
      const hashed = await bcrypt.hash('admin', 10);
      
      // Usa updateOne para NÃO disparar o pre-save (evita double-hash)
      await User.updateOne({ _id: admin._id }, { $set: { password: hashed } });
      
      // Verifica se funcionou
      const check = await User.findOne({ username: 'admin' }).select('+password');
      const ok = await bcrypt.compare('admin', check.password);
      console.log('✅ Senha resetada. Verificação bcrypt.compare("admin"):', ok);
    }
    
    process.exit(0);
  } catch (err) {
    console.error('❌ Erro:', err);
    process.exit(1);
  }
})();
