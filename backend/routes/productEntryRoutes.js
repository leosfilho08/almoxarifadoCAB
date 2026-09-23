const express = require('express');
const productEntryController = require('../controllers/productEntryController');
const xmlImportController = require('../controllers/xmlImportController');
const { authenticateAdmin } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { productEntrySchema } = require('../validators/productEntryValidator');
const multer = require('multer');
const upload = multer({ storage: multer.memoryStorage() });

const router = express.Router();

router.use(authenticateAdmin); // Apenas admins podem gerenciar entradas de produtos

router.route('/')
    .get(productEntryController.getAll)
    .post(validate(productEntrySchema), productEntryController.create);

router.post('/parse-xml', upload.single('file'), xmlImportController.parseXML);
router.post('/finalize-import', xmlImportController.finalizeImport);
router.post('/parse-key', xmlImportController.parseAccessKey);           // chave de acesso do cupom
router.get('/by-barcode/:code', xmlImportController.findByBarcode);      // leitor de código de barras

router.route('/:id')
    .get(productEntryController.getById)
    .put(validate(productEntrySchema), productEntryController.update)
    .delete(productEntryController.remove);

module.exports = router;

