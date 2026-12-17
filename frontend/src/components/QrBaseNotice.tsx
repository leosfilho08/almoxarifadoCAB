import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { IconAlert, IconCheck, IconEdit } from './ui/Icons';
import { cn } from './ui/cn';
import { isLocalUrl } from '../lib/publicUrl';

type QrBase = { base: string; source: string; isLocal: boolean; candidates: { interface: string; url: string }[]; setOverride: (url: string) => void };

/** Faixa "O QR Code abrirá: <endereço>" com a janela para trocar o endereço (mesmo comportamento da tela de Etiquetas). */
export const QrBaseNotice: React.FC<{ qrBase: QrBase; className?: string }> = ({ qrBase, className }) => {
    const [open, setOpen] = useState(false);
    const [draft, setDraft] = useState('');
    const origem = qrBase.source === 'manual' ? 'definido por você' : qrBase.source === 'env' ? 'PUBLIC_URL do servidor' : qrBase.source === 'browser' ? 'endereço atual' : qrBase.source === 'auto' ? 'IP detectado do servidor' : 'somente este computador';

    return (
        <>
            <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-3 py-2 text-sm',
                qrBase.isLocal ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800', className)} data-testid="qr-base">
                {qrBase.isLocal ? <IconAlert className="h-4 w-4" /> : <IconCheck className="h-4 w-4" />}
                <span>O QR Code abrirá: <b className="font-mono">{qrBase.base}</b> <span className="ml-1 text-xs opacity-80">({origem})</span></span>
                {qrBase.isLocal && <span className="text-xs">Outros aparelhos não conseguirão abrir. Defina o IP do servidor.</span>}
                <button onClick={() => { setDraft(qrBase.base); setOpen(true); }} className="ml-auto inline-flex items-center gap-1 text-xs font-bold underline-offset-2 hover:underline"><IconEdit className="h-3.5 w-3.5" />Alterar</button>
            </div>

            <Modal isOpen={open} onClose={() => setOpen(false)} size="md" title="Endereço do QR Code"
                subtitle="Endereço que celulares e outros computadores usam para acessar o sistema"
                footer={<div className="flex flex-wrap justify-between gap-2">
                    <Button variant="ghost" onClick={() => { qrBase.setOverride(''); setOpen(false); toast.success('Voltou para o endereço automático.'); }}>Usar automático</Button>
                    <div className="flex gap-2">
                        <Button variant="secondary" onClick={() => setOpen(false)}>Cancelar</Button>
                        <Button onClick={() => {
                            if (!/^https?:\/\/[^\s/]+/i.test(draft.trim())) { toast.error('Informe um endereço como http://192.168.1.43:4000'); return; }
                            qrBase.setOverride(draft); setOpen(false); toast.success('Endereço salvo neste navegador.');
                        }}>Salvar</Button>
                    </div>
                </div>}>
                <div className="space-y-4 text-sm">
                    <Input label="Endereço" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="http://192.168.1.43:4000" className="font-mono" />
                    {qrBase.candidates.length > 0 && (
                        <div>
                            <p className="field-label">Endereços detectados neste servidor</p>
                            <div className="flex flex-wrap gap-2">
                                {qrBase.candidates.map((c) => (
                                    <button key={c.url} onClick={() => setDraft(c.url)} className={cn('rounded-lg border px-3 py-1.5 font-mono text-xs', draft === c.url ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-gray-200 hover:border-primary-300')}>
                                        {c.url} <span className="font-sans text-gray-500">({c.interface})</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                    {draft && isLocalUrl(draft) && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">“localhost” só funciona no próprio servidor. Use o IP da máquina na rede.</p>}
                    <div className="rounded-lg bg-gray-50 p-3 text-gray-600">
                        <p>Para fixar para todos os computadores, defina <code className="rounded bg-gray-200 px-1">PUBLIC_URL=http://IP:4000</code> no arquivo <code className="rounded bg-gray-200 px-1">backend/.env</code>. Recomenda-se IP fixo (reserva no roteador/DHCP).</p>
                    </div>
                </div>
            </Modal>
        </>
    );
};
