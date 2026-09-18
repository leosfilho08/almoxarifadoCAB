const PatrimonyResponsible = require('../models/PatrimonyResponsible');
const createGenericController = require('./genericController');

module.exports = createGenericController(PatrimonyResponsible, '', { sort: { name: 1 } });
