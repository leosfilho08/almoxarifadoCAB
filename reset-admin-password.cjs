require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const connectDB = require('./backend/config/db');
const User = require('./backend/models/User');

(async () => {
  try {
    await connectDB();
    let admin = await User.findOne({ username: 'admin' });
    if (!admin) {
      console.log('Admin not found, creating default admin...');
      const hash = await bcrypt.hash('admin', 10);
      admin = await User.create({ name: 'Administrador', username: 'admin', password: 'admin', role: 'Admin' });
      // password will be hashed by pre-save hook
      console.log('Admin created with password \"admin\"');
    } else {
      const hash = await bcrypt.hash('admin', 10);
      admin.password = hash;
      await admin.save();
      console.log('Admin password reset to \"admin\"');
    }
    process.exit(0);
  } catch (err) {
    console.error('Error resetting admin password:', err);
    process.exit(1);
  }
})();
