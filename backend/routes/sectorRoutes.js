const express = require('express');
const sectorController = require('../controllers/genericController')(require('../models/Sector'));
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');
const validate = require('../middleware/validate');
const { sectorSchema } = require('../validators/sectorValidator');

const router = express.Router();

router.get('/', authenticateToken, sectorController.getAll);
router.get('/:id', authenticateToken, sectorController.getById);

const Order = require('../models/Order');

router.post('/', requirePermission(PERMISSIONS.SECTOR_WRITE), validate(sectorSchema), sectorController.create);
router.put('/:id', requirePermission(PERMISSIONS.SECTOR_WRITE), validate(sectorSchema), sectorController.update);

router.delete('/:id', requirePermission(PERMISSIONS.SECTOR_WRITE), async (req, res, next) => {
    try {
        const { id } = req.params;
        const Sector = require('../models/Sector');
        
        // Verifica se o setor está em uso em pedidos
        const isUsed = await Order.exists({ sectorId: id });
        
        if (isUsed) {
            await Sector.findByIdAndUpdate(id, { isActive: false });
            return res.status(200).json({ 
                message: 'Setor desativado com sucesso (mantido no histórico por estar vinculado a pedidos).',
                softDeleted: true 
            });
        }
        
        // Se não estiver em uso, removemos fisicamente
        const document = await Sector.findByIdAndDelete(id);
        if (!document) {
            return res.status(404).json({ message: 'Setor não encontrado.' });
        }
        res.status(204).send();
    } catch (error) {
        next(error);
    }
});


/** POST /sectors/:id/request-token — gera um código novo para o QR (invalida o cartaz antigo). */
router.post('/:id/request-token', requirePermission(PERMISSIONS.SECTOR_WRITE), async (req, res, next) => {
    try {
        const Sector = require('../models/Sector');
        const setor = await Sector.findByIdAndUpdate(
            req.params.id,
            { $set: { requestToken: Sector.novoToken(), allowPublicRequests: req.body?.allowPublicRequests !== false } },
            { new: true }
        );
        if (!setor) return res.status(404).json({ message: 'Setor não encontrado.' });
        res.json(setor);
    } catch (error) {
        next(error);
    }
});

module.exports = router;
