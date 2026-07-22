const express = require('express');
const router = express.Router();
const patrimonyLocationController = require('../controllers/patrimonyLocationController');

router.get('/', patrimonyLocationController.getAll);
router.get('/:id', patrimonyLocationController.getById);
router.post('/', patrimonyLocationController.create);
router.put('/:id', patrimonyLocationController.update);
router.delete('/:id', patrimonyLocationController.remove);

module.exports = router;
