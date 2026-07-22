const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const connectDB = require('./backend/config/db');
const User = require('./backend/models/User');

(async () => {
  try {
    await connectDB();
    // Busca admin incluindo a senha (select:false)
    const admin = await User.findOne({ username: 'admin' }).select('+password');
    const hashed = await bcrypt.hash('admin', 10);
    if (!admin) {
      console.log('Admin not found, creating default admin...');
      // Use plain password, pre‑save hook will hash it once
      await User.create({ name: 'Administrador', username: 'admin', password: 'admin', role: 'Admin' });
      console.log('Admin created with password "admin"');
    } else {
      // Direct update to avoid triggering pre‑save re‑hash
      await User.updateOne({ _id: admin._id }, { $set: { password: hashed } });
      console.log('Admin password reset to "admin"');
    }
    process.exit(0);
  } catch (err) {
    console.error('Error resetting admin password:', err);
    process.exit(1);
  }
})();
