const express = require('express');
const Sector = require('../models/Sector');
const sectorController = require('../controllers/genericController')(Sector);
const { authenticateToken, authenticateAdmin } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { sectorSchema } = require('../validators/sectorValidator');

const router = express.Router();

// Setores desativados (ex: vinculados a pedidos antigos) precisam continuar
// aparecendo em relatórios históricos — só o catálogo padrão (dropdowns de
// criação de pedido, etc.) deve esconder os inativos.
router.get('/', authenticateToken, async (req, res, next) => {
    try {
        const { includeInactive } = req.query;
        const query = includeInactive === 'true' ? {} : { isActive: { $ne: false } };
        const results = await Sector.find(query);
        res.json(results);
    } catch (error) {
        next(error);
    }
});
router.get('/:id', authenticateToken, sectorController.getById);

const Order = require('../models/Order');

router.post('/', authenticateAdmin, validate(sectorSchema), sectorController.create);
router.put('/:id', authenticateAdmin, validate(sectorSchema), sectorController.update);

router.delete('/:id', authenticateAdmin, async (req, res, next) => {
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

module.exports = router;
