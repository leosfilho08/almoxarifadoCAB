const PatrimonyLocation = require('../models/PatrimonyLocation');
const createGenericController = require('./genericController');

const patrimonyLocationController = createGenericController(PatrimonyLocation);

module.exports = patrimonyLocationController;
