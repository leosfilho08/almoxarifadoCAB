// Inicialização comum dos scripts de linha de comando
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
require('../config/mongoosePlugins');
const connectDB = require('../config/db');
module.exports = { connectDB, mongoose: require('mongoose') };
