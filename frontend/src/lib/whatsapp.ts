/**
 * Aviso pelo WhatsApp sem integração paga: monta o link "clique para conversar"
 * (wa.me) com a mensagem pronta. Quem está no almoxarifado só confere e envia.
 */
export const numeroWhatsapp = (bruto?: string) => {
    const d = String(bruto || '').replace(/\D/g, '');
    if (d.length < 10) return '';                       // ramal, texto ou número incompleto
    return d.length <= 11 ? `55${d}` : d;               // sem DDI: assume Brasil
};

export const mensagemPedidoAutorizado = (order: any) => {
    const num = String(order.id || order._id).slice(-6).toUpperCase();
    const itens = (order.items || []).slice(0, 8).map((i: any) => `• ${i.productId?.name || 'item'}: ${i.quantity}`).join('\n');
    const mais = (order.items || []).length > 8 ? '\n• ...' : '';
    return `Olá! Seu pedido de material #${num}${order.sectorId?.name ? ` (${order.sectorId.name})` : ''} foi AUTORIZADO e já está separado no almoxarifado.\n${itens}${mais}\n\nPasse no almoxarifado para retirar. — GAP · Colégio Americano Batista`;
};

/** Link do WhatsApp para o pedido, ou '' se não houver número de quem pediu. */
export const linkWhatsappPedido = (order: any) => {
    const numero = numeroWhatsapp(order.createdBy?.phone) || numeroWhatsapp(order.requesterContact);
    return numero ? `https://wa.me/${numero}?text=${encodeURIComponent(mensagemPedidoAutorizado(order))}` : '';
};
