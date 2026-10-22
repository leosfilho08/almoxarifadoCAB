/**
 * Expiração automática de reservas.
 *
 * Pedido autorizado e não retirado há mais de N dias (configurado em Configurações) tem a
 * reserva liberada: o material volta a ficar disponível para outros setores. O pedido passa
 * a "Negado", com o motivo registrado, para quem pediu saber o que aconteceu (aparece no sino).
 * N = 0 desliga a rotina.
 */
const Order = require('../models/Order');
const reserva = require('./reservation');
const { lerConfiguracoes } = require('./settings');
const log = require('./logger');

const expirarReservas = async () => {
    const { reservaExpiraDias } = await lerConfiguracoes();
    if (!reservaExpiraDias) return { expiradas: 0, desligado: true };
    const limite = new Date(Date.now() - reservaExpiraDias * 86400000);
    const vencidas = await Order.find({ status: 'Autorizado', stockMode: 'reserva', stockReleasedAt: { $exists: false }, authorizedAt: { $lte: limite } }).lean();
    let expiradas = 0;
    for (const o of vencidas) {
        try {
            await reserva.liberar(o);
            await Order.updateOne({ _id: o._id, status: 'Autorizado', stockReleasedAt: { $exists: false } }, {
                $set: { status: 'Negado', deniedAt: new Date(), denialReason: `Reserva expirada: não retirado em ${reservaExpiraDias} dia(s).`, reservationExpiredAt: new Date() },
            });
            expiradas++;
        } catch (e) { log.warn(`Não foi possível expirar a reserva do pedido ${o._id}: ${e.message}`); }
    }
    if (expiradas) log.info(`Reservas expiradas: ${expiradas} pedido(s) não retirados em ${reservaExpiraDias} dia(s) — material liberado.`);
    return { expiradas, dias: reservaExpiraDias };
};

const iniciarExpiracaoDeReservas = () => {
    const rodar = () => expirarReservas().catch((e) => log.warn(`Expiração de reservas: ${e.message}`));
    setTimeout(rodar, 90 * 1000).unref();
    setInterval(rodar, 60 * 60 * 1000).unref();   // de hora em hora
};

module.exports = { expirarReservas, iniciarExpiracaoDeReservas };
