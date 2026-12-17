import React, { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Button } from './ui/Button';
import { prepararFoto, tratarFalhaFoto } from '../lib/photo';
import { uploadAssetPhoto, deleteAssetPhoto } from '../lib/api';
import { useConfirm } from './ui/ConfirmProvider';

/** Foto do bem patrimonial: tirar pelo celular ou enviar arquivo (a foto é reduzida e limpa de dados de localização antes de subir). */
export const AssetPhotoEditor: React.FC<{ id: string; photoUrl?: string; editable: boolean; onChange?: (url: string) => void }> = ({ id, photoUrl, editable, onChange }) => {
    const confirmar = useConfirm();
    const camera = useRef<HTMLInputElement>(null);
    const arquivo = useRef<HTMLInputElement>(null);
    const [atual, setAtual] = useState(photoUrl || '');
    const [ocupado, setOcupado] = useState(false);

    const enviar = async (blob: Blob, origem: 'manual' | 'camera') => {
        setOcupado(true);
        try {
            const p = await prepararFoto(blob, 'inteiro');
            const r = await uploadAssetPhoto(id, p.foto, p.miniatura, origem);
            setAtual(r.photo.url); onChange?.(r.photo.url);
            toast.success('Foto salva.');
        } catch (e: any) { toast.error(tratarFalhaFoto('foto-bem', e, blob)); }
        finally { setOcupado(false); }
    };
    const excluir = async () => {
        if (!(await confirmar({ message: 'Excluir a foto deste bem?', confirmLabel: 'Excluir foto' }))) return;
        setOcupado(true);
        try { await deleteAssetPhoto(id); setAtual(''); onChange?.(''); toast.success('Foto excluída.'); }
        catch (e: any) { toast.error(e.message); } finally { setOcupado(false); }
    };

    return (
        <div className="flex items-center gap-3">
            <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-gray-200 bg-gray-50" data-testid="foto-bem">
                {atual ? <img src={atual} alt="Foto do bem" className="h-full w-full object-cover" /> : <div className="flex h-full w-full items-center justify-center p-2 text-center text-[11px] text-gray-400">Sem foto</div>}
                {ocupado && <div className="absolute inset-0 flex items-center justify-center bg-white/70"><span className="h-5 w-5 animate-spin rounded-full border-2 border-primary-500 border-t-transparent" /></div>}
            </div>
            {editable && (
                <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" onClick={() => camera.current?.click()} disabled={ocupado}>{atual ? 'Nova foto' : 'Tirar foto'}</Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => arquivo.current?.click()} disabled={ocupado}>Enviar arquivo</Button>
                    {atual && <Button type="button" size="sm" variant="ghost" className="text-red-600" onClick={excluir} disabled={ocupado}>Excluir</Button>}
                    <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) enviar(f, 'camera'); }} />
                    <input ref={arquivo} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) enviar(f, 'manual'); }} />
                </div>
            )}
        </div>
    );
};
