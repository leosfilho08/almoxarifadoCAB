const PatrimonyResponsible = require('../models/PatrimonyResponsible');
const createGenericController = require('./genericController');

const patrimonyResponsibleController = createGenericController(PatrimonyResponsible);

module.exports = patrimonyResponsibleController;
