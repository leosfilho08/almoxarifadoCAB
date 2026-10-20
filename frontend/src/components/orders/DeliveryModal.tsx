import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import type { Order } from '../../types';
import { useData } from '../../context/DataContext';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Segmented } from '../ui/Common';
import { IconCheck } from '../ui/Icons';
import { SignaturePad, SignaturePadHandle } from '../SignaturePad';
import { markOrderDelivered, confirmReceiptAtCounter } from '../../lib/api';
import { useQrBaseUrl } from '../../lib/publicUrl';
import { qrDataUrl } from '../../lib/qr';
import { dateTimeBR, plural } from '../../lib/format';
import { orderNo } from '../../lib/orders';

/**
 * Entrega sem papel: o almoxarife marca a entrega e o recebimento é confirmado
 * pelo celular de quem retirou (QR) ou assinando na tela do balcão.
 */
export const DeliveryModal: React.FC<{ order: Order | null; onClose: () => void }> = ({ order, onClose }) => {
    const { refresh } = useData();
    const qrBase = useQrBaseUrl();
    const [modo, setModo] = useState<'qr' | 'balcao'>('qr');
    const [link, setLink] = useState('');
    const [qr, setQr] = useState('');
    const [nome, setNome] = useState('');
    const [salvando, setSalvando] = useState(false);
    const [confirmado, setConfirmado] = useState<{ nome: string; quando: string } | null>(null);
    const assinatura = useRef<SignaturePadHandle>(null);

    useEffect(() => {
        if (!order) return;
        setConfirmado(order.receipt?.confirmedAt ? { nome: order.receipt.confirmedByName, quando: String(order.receipt.confirmedAt) } : null);
        setNome(order.createdBy?.name || (order as any).requesterName || '');
        markOrderDelivered(order.id)
            .then(async (r) => {
                const url = `${qrBase.base}${r.receiptPath}`;
                setLink(url);
                setQr(await qrDataUrl(url, 420));
            })
            .catch((e) => toast.error(e.message));
    }, [order, qrBase.base]);

    // Enquanto o modal estiver aberto, verifica se o solicitante já confirmou pelo celular
    useEffect(() => {
        if (!order || confirmado) return;
        const id = window.setInterval(async () => {
            await refresh(['orders'] as any);
        }, 5000);
        return () => window.clearInterval(id);
    }, [order, confirmado, refresh]);

    useEffect(() => {
        if (order?.receipt?.confirmedAt && !confirmado) {
            setConfirmado({ nome: order.receipt.confirmedByName, quando: String(order.receipt.confirmedAt) });
            toast.success(`Recebimento confirmado por ${order.receipt.confirmedByName}.`);
        }
    }, [order, confirmado]);

    if (!order) return null;

    const confirmarNoBalcao = async () => {
        if (nome.trim().length < 3) { toast.error('Informe o nome de quem está recebendo.'); return; }
        setSalvando(true);
        try {
            await confirmReceiptAtCounter(order.id, nome.trim(), assinatura.current?.toDataURL());
            await refresh(['orders'] as any);
            setConfirmado({ nome: nome.trim(), quando: new Date().toISOString() });
            toast.success('Recebimento registrado. Sem papel, sem assinatura para buscar.');
        } catch (e: any) { toast.error(e.message); } finally { setSalvando(false); }
    };

    return (
        <Modal isOpen onClose={onClose} size="md" title={`Entrega do pedido ${orderNo(order)}`}
            subtitle={`${order.sectorId?.name || ''} · ${plural(order.items.length, 'item', 'itens')}`}
            footer={<div className="flex justify-end gap-2"><Button variant={confirmado ? 'primary' : 'secondary'} onClick={onClose}>{confirmado ? 'Concluir' : 'Fechar'}</Button></div>}>
            {confirmado ? (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center">
                    <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/20 text-3xl">✓</div>
                    <p className="text-lg font-black text-emerald-900">Recebimento confirmado</p>
                    <p className="text-sm text-emerald-800">Por <b>{confirmado.nome}</b> em {dateTimeBR(confirmado.quando)}</p>
                    <p className="mt-2 text-xs text-emerald-700">A trilha (quem pediu, autorizou, entregou e recebeu) ficou registrada no pedido.</p>
                </div>
            ) : (
                <div className="space-y-4">
                    {order.stockMode === 'reserva' && !order.stockReleasedAt && (
                        <p className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900">
                            O material estava <b>reservado</b>. Ao abrir esta entrega, a <b>baixa no estoque</b> foi feita.
                        </p>
                    )}
                    <Segmented value={modo} onChange={setModo} options={[
                        { value: 'qr', label: 'Celular de quem retira' },
                        { value: 'balcao', label: 'Assinar aqui no balcão' },
                    ]} />

                    {modo === 'qr' ? (
                        <div className="space-y-3 text-center">
                            <p className="text-sm text-gray-600">Peça para a pessoa apontar a câmera do celular. Ela confere os itens e confirma — a tela avisa aqui automaticamente.</p>
                            {qr ? <img src={qr} alt="QR Code do recibo" className="mx-auto h-56 w-56 rounded-xl border border-gray-200 bg-white p-2" /> : <div className="mx-auto h-56 w-56 animate-pulse rounded-xl bg-gray-100" />}
                            {link && (
                                <div className="flex flex-col gap-2 sm:flex-row">
                                    <input readOnly value={link} className="field flex-1 text-xs" onFocus={(e) => e.currentTarget.select()} aria-label="Link do recibo" />
                                    <Button variant="outline" onClick={() => { navigator.clipboard?.writeText(link); toast.success('Link copiado — envie por WhatsApp ou e-mail.'); }}>Copiar link</Button>
                                </div>
                            )}
                            <p className="text-xs text-gray-500">Aguardando a confirmação...</p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <p className="text-sm text-gray-600">Use quando a pessoa estiver no balcão e não quiser usar o celular.</p>
                            <Input label="Nome de quem está recebendo" value={nome} onChange={(e) => setNome(e.target.value)} />
                            <SignaturePad ref={assinatura} label="Assinatura na tela (opcional)" />
                            <Button variant="success" className="w-full" icon={<IconCheck className="h-4 w-4" />} loading={salvando} onClick={confirmarNoBalcao}>Registrar recebimento</Button>
                        </div>
                    )}
                </div>
            )}
        </Modal>
    );
};
