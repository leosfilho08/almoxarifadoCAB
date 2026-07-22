const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const connectDB = require('./config/db');
const User = require('./models/User');
const { INITIAL_USERS } = require('./config/initialData');

const fix = async () => {
    await connectDB();
    const admin = await User.findOne({ username: 'admin' }).select('+password');
    
    if (!admin) {
        console.log("Admin not found! Creating default users...");
        await User.create(INITIAL_USERS);
        console.log("Default users created!");
    } else {
        console.log("Admin found. Checking password...");
        const isMatch = await admin.comparePassword('admin');
        if (!isMatch) {
            console.log("Password doesn't match 'admin'. It might be stored in plain text or incorrectly hashed.");
            console.log("Resetting admin password...");
            admin.password = 'admin';
            await admin.save();
            console.log("Admin password reset to 'admin'.");
        } else {
            console.log("Admin password is correct! The login should be working.");
            console.log("Current admin data:", JSON.stringify(admin, null, 2));
        }
    }
    process.exit(0);
};

fix().catch(err => {
    console.error(err);
    process.exit(1);
});
