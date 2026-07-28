const mongoose = require('mongoose');

// Documento único (singleton): sempre lido/gravado com o mesmo _id fixo, para
// não precisar de lógica extra para "achar o documento de configuração".
const SINGLETON_ID = 'order-notification-settings';

const notificationSettingsSchema = new mongoose.Schema({
    _id: { type: String, default: SINGLETON_ID },
    orderCreatedSubject: {
        type: String,
        default: 'Novo pedido registrado — {{sectorName}}',
    },
    orderCreatedBody: {
        type: String,
        default: 'Um novo pedido foi registrado por {{createdByName}} para o setor {{sectorName}} e aguarda autorização.\n\nItens:\n{{itemsList}}\n\nAcesse o sistema para revisar.',
    },
}, { timestamps: true });

notificationSettingsSchema.set('toJSON', {
    transform: (document, returnedObject) => {
        returnedObject.id = returnedObject._id;
        delete returnedObject.__v;
    }
});

const NotificationSettings = mongoose.model('NotificationSettings', notificationSettingsSchema);

module.exports = { NotificationSettings, SINGLETON_ID };
