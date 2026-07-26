const PatrimonyMovement = require('../models/PatrimonyMovement');
const Patrimony = require('../models/Patrimony');
const createGenericController = require('./genericController');

// O controlador básico gerencia CRUD simples
const baseController = createGenericController(PatrimonyMovement, ['patrimonyId', 'originSector', 'destinationSector', 'requestedBy', 'authorizedBy']);

// Extende com lógica de autorização (atualiza estoque se necessário)
const patrimonyMovementController = {
    ...baseController,
    
    // Sobrescreve update para lidar com lógica de autorização
    update: async (req, res, next) => {
        try {
            const { id } = req.params;
            const { status } = req.body;

            if (status !== 'Autorizado') {
                const updated = await PatrimonyMovement.findByIdAndUpdate(id, { status }, { new: true })
                    .populate(['patrimonyId', 'originSector', 'destinationSector', 'requestedBy', 'authorizedBy']);
                if (!updated) return res.status(404).json({ message: 'Movimentação não encontrada' });
                return res.json(updated);
            }

            // Reivindica a autorização de forma atômica: se duas requisições chegarem
            // ao mesmo tempo para a mesma movimentação, só uma consegue o "match" no
            // filtro (status ainda não Autorizado) e prossegue para mover o patrimônio.
            const claimedMovement = await PatrimonyMovement.findOneAndUpdate(
                { _id: id, status: { $ne: 'Autorizado' } },
                {
                    $set: {
                        status: 'Autorizado',
                        authorizedAt: new Date(),
                        authorizedBy: req.user.id || req.user._id,
                    },
                },
                { new: true }
            ).populate(['patrimonyId', 'originSector', 'destinationSector', 'requestedBy', 'authorizedBy']);

            if (!claimedMovement) {
                const existing = await PatrimonyMovement.findById(id);
                if (!existing) return res.status(404).json({ message: 'Movimentação não encontrada' });
                return res.status(409).json({ message: 'Esta movimentação já foi autorizada por outra requisição.' });
            }

            const patrimony = await Patrimony.findById(claimedMovement.patrimonyId);
            if (!patrimony) return res.status(404).json({ message: 'Patrimônio não encontrado' });

            // Garantimos que pegamos apenas o ID mesmo com destinationSector populado
            const newSectorId = claimedMovement.destinationSector.id || claimedMovement.destinationSector._id || claimedMovement.destinationSector;
            patrimony.sector = newSectorId;
            await patrimony.save();

            res.json(claimedMovement);
        } catch (error) {
            next(error);
        }
    }
};

module.exports = patrimonyMovementController;
