import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Card, CardHeader } from './ui/Card';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { getAppSettings, saveAppSettings, expireReservationsNow, AppSettings } from '../lib/api';
import { useConfirm } from './ui/ConfirmProvider';

/** Reservas que expiram sozinhas e aviso por e-mail ao autorizar. */
export const ReservationSettingsCard: React.FC = () => {
    const confirm = useConfirm();
    const [s, setS] = useState<AppSettings | null>(null);
    const [dias, setDias] = useState('0');
    const [salvando, setSalvando] = useState(false);

    useEffect(() => { getAppSettings().then((r) => { setS(r); setDias(String(r.reservaExpiraDias)); }).catch(() => setS(null)); }, []);
    if (!s) return null;

    const salvar = async (parcial: Partial<AppSettings>) => {
        setSalvando(true);
        try { const r = await saveAppSettings(parcial); setS(r); setDias(String(r.reservaExpiraDias)); toast.success('Configuração salva.'); }
        catch (e: any) { toast.error(e.message); } finally { setSalvando(false); }
    };

    const liberarAgora = async () => {
        if (!(await confirm({ title: 'Liberar reservas vencidas agora', message: `Pedidos autorizados e não retirados há mais de ${s.reservaExpiraDias} dia(s) serão marcados como negados, e o material volta a ficar disponível.\nQuem pediu verá o aviso no sino.`, confirmLabel: 'Liberar agora' }))) return;
        try {
            const r = await expireReservationsNow();
            toast.success(r.expiradas ? `${r.expiradas} reserva(s) liberada(s).` : 'Nenhuma reserva vencida.');
        } catch (e: any) { toast.error(e.message); }
    };

    return (
        <Card>
            <CardHeader title="Reservas e avisos" subtitle="O que acontece com pedidos autorizados que ninguém retira, e como quem pediu fica sabendo." />
            <div className="space-y-4 p-5 text-sm">
                <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                    <Input containerClassName="sm:w-64" label="Liberar a reserva depois de (dias)" type="number" min="0" max="365" value={dias}
                        onChange={(e) => setDias(e.target.value)} hint="0 = nunca liberar sozinho (padrão)" />
                    <Button onClick={() => salvar({ reservaExpiraDias: Number(dias) || 0 })} loading={salvando}>Salvar</Button>
                    {s.reservaExpiraDias > 0 && <Button variant="outline" onClick={liberarAgora}>Liberar vencidas agora</Button>}
                </div>
                <p className="text-gray-600">
                    {s.reservaExpiraDias > 0
                        ? <>Pedido autorizado e não retirado em <b>{s.reservaExpiraDias} dia(s)</b> tem a reserva liberada automaticamente (o sistema confere de hora em hora). O pedido passa a <b>negado</b>, com o motivo "reserva expirada", e quem pediu vê o aviso no sino.</>
                        : <>Desligado: reservas paradas só aparecem destacadas na tela de Pedidos e no sino de quem entrega.</>}
                </p>
                <label className="flex items-start gap-3 rounded-xl border border-gray-200 p-3">
                    <input type="checkbox" className="mt-1 h-4 w-4 accent-primary-600" checked={s.avisarAprovacaoPorEmail}
                        onChange={(e) => salvar({ avisarAprovacaoPorEmail: e.target.checked })} />
                    <span>
                        <span className="block font-semibold text-gray-900">Avisar por e-mail quando o pedido for autorizado</span>
                        <span className="block text-xs text-gray-500">Usa o mesmo e-mail de envio do relatório mensal. Chega a quem tiver e-mail no cadastro de usuário (ou informado no pedido pelo QR). Para WhatsApp, use o botão "Avisar pelo WhatsApp" no pedido.</span>
                    </span>
                </label>
            </div>
        </Card>
    );
};
