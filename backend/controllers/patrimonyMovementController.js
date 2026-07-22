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
            
            const movement = await PatrimonyMovement.findById(id);
            if (!movement) return res.status(404).json({ message: 'Movimentação não encontrada' });
            
            // Se estiver autorizando e ainda não foi autorizado
            if (status === 'Autorizado' && movement.status !== 'Autorizado') {
                const patrimony = await Patrimony.findById(movement.patrimonyId);
                if (!patrimony) return res.status(404).json({ message: 'Patrimônio não encontrado' });
                
                // Atualiza o setor do patrimônio para o setor de destino da movimentação
                // Garantimos que pegamos apenas o ID se destinationSector estiver populado por algum motivo
                const newSectorId = movement.destinationSector.id || movement.destinationSector._id || movement.destinationSector;
                
                patrimony.sector = newSectorId;
                await patrimony.save();
                
                req.body.authorizedAt = new Date();
                req.body.authorizedBy = req.user.id || req.user._id;
            }
            
            // Remove ID do body para evitar conflitos no MongoDB
            delete req.body.id;
            delete req.body._id;

            // Chama a lógica original de update
            const updated = await PatrimonyMovement.findByIdAndUpdate(id, req.body, { new: true })
                .populate(['patrimonyId', 'originSector', 'destinationSector', 'requestedBy', 'authorizedBy']);
            
            res.json(updated);
        } catch (error) {
            next(error);
        }
    }
};

module.exports = patrimonyMovementController;
