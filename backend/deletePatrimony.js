require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('./config/db');

const Patrimony = require('./models/Patrimony');
const PatrimonyLocation = require('./models/PatrimonyLocation');
const PatrimonyMovement = require('./models/PatrimonyMovement');
const PatrimonyResponsible = require('./models/PatrimonyResponsible');
const PatrimonySector = require('./models/PatrimonySector');

const deleteData = async () => {
    try {
        await connectDB();
        console.log('Conectado ao banco. Apagando dados de patrimônio...');

        await Patrimony.deleteMany({});
        await PatrimonyLocation.deleteMany({});
        await PatrimonyMovement.deleteMany({});
        await PatrimonyResponsible.deleteMany({});
        await PatrimonySector.deleteMany({});

        console.log('Dados de patrimônio apagados com sucesso!');
        process.exit(0);
    } catch (error) {
        console.error('Erro ao apagar dados:', error);
        process.exit(1);
    }
};

deleteData();
