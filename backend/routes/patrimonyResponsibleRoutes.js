const express = require('express');
const router = express.Router();
const patrimonyResponsibleController = require('../controllers/patrimonyResponsibleController');

router.get('/', patrimonyResponsibleController.getAll);
router.get('/:id', patrimonyResponsibleController.getById);
router.post('/', patrimonyResponsibleController.create);
router.put('/:id', patrimonyResponsibleController.update);
router.delete('/:id', patrimonyResponsibleController.remove);

module.exports = router;
