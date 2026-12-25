import React, { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Button } from './ui/Button';
import { cn } from './ui/cn';
import { prepararFoto, tratarFalhaFoto, Enquadramento, FotoPreparada, REGRAS_FOTO } from '../lib/photo';
import { uploadProductPhoto, deleteProductPhoto, suggestProductPhoto, fetchSuggestedImage } from '../lib/api';
import { useConfirm } from './ui/ConfirmProvider';

interface Props {
    productId?: string;                     // sem id (produto novo): a foto fica pendente e sobe ao salvar
    photoUrl?: string;
    /** Autor e licença quando a imagem veio da internet (Creative Commons) */
    photoCredit?: string;
    barcode?: string;
    onChange?: (photo: any | null) => void;
    /** Produto novo: entrega a foto preparada para o formulário enviar depois de criar o produto */
    onPending?: (pendente: { foto: FotoPreparada; origem: 'manual' | 'camera' | 'codigo_de_barras' } | null) => void;
}

/** Foto do produto: tirar pelo celular, enviar arquivo, sugerir pelo código de barras e excluir. */
export const ProductPhotoEditor: React.FC<Props> = ({ productId, photoUrl, photoCredit, barcode, onChange, onPending }) => {
    const confirm = useConfirm();
    const camera = useRef<HTMLInputElement>(null);
    const arquivo = useRef<HTMLInputElement>(null);
    const [modo, setModo] = useState<Enquadramento>('inteiro');
    const [original, setOriginal] = useState<{ blob: Blob; origem: 'manual' | 'camera' | 'codigo_de_barras' } | null>(null);
    const [preparada, setPreparada] = useState<FotoPreparada | null>(null);
    const [ocupado, setOcupado] = useState(false);
    const [atual, setAtual] = useState(photoUrl || '');
    const [sugestoes, setSugestoes] = useState<{ url: string; fonte: string; nome: string }[] | null>(null);

    const preparar = async (blob: Blob, origem: 'manual' | 'camera' | 'codigo_de_barras', enquadramento = modo) => {
        setOcupado(true);
        try {
            const p = await prepararFoto(blob, enquadramento);
            setOriginal({ blob, origem });
            setPreparada(p);
            if (!productId) onPending?.({ foto: p, origem });
        } catch (e: any) {
            // erro inesperado: mostra o tipo na tela e registra no servidor (aparelho, etapa, tamanho) para o TI diagnosticar
            toast.error(tratarFalhaFoto('foto-produto', e, blob));
        } finally { setOcupado(false); }
    };

    const trocarEnquadramento = (m: Enquadramento) => {
        setModo(m);
        if (original) preparar(original.blob, original.origem, m);
    };

    const salvar = async () => {
        if (!preparada || !productId || !original) return;
        setOcupado(true);
        try {
            const r = await uploadProductPhoto(productId, preparada.foto, preparada.miniatura, original.origem);
            setAtual(r.photo.url);
            setPreparada(null); setOriginal(null);
            onChange?.(r.photo);
            toast.success(`Foto salva (${r.photo.sizeKB} KB).`);
        } catch (e: any) { toast.error(e.message); } finally { setOcupado(false); }
    };

    const excluir = async () => {
        if (!productId || !(await confirm({ message: 'Excluir a foto deste produto?', confirmLabel: 'Excluir foto' }))) return;
        setOcupado(true);
        try { await deleteProductPhoto(productId); setAtual(''); onChange?.(null); toast.success('Foto excluída.'); }
        catch (e: any) { toast.error(e.message); } finally { setOcupado(false); }
    };

    const buscarPeloCodigo = async () => {
        if (!barcode) return;
        setOcupado(true);
        try {
            const r = await suggestProductPhoto(barcode);
            setSugestoes(r.sugestoes);
            if (!r.sugestoes.length) toast(r.message || 'Nenhuma foto encontrada para este código.');
        } catch (e: any) { toast.error(e.message); } finally { setOcupado(false); }
    };

    const usarSugestao = async (url: string) => {
        setOcupado(true);
        try { const blob = await fetchSuggestedImage(url); setSugestoes(null); await preparar(blob, 'codigo_de_barras'); }
        catch (e: any) { toast.error(e.message); setOcupado(false); }
    };

    const mostrando = preparada?.previa || atual;

    return (
        <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4">
            <p className="field-label !mb-2">Foto do produto</p>
            <div className="flex flex-col sm:flex-row gap-4">
                <div className="relative h-36 w-36 shrink-0 overflow-hidden rounded-xl border border-gray-200 bg-white">
                    {mostrando
                        ? <img src={mostrando} alt="Foto do produto" className="h-full w-full object-contain" />
                        : <div className="flex h-full w-full items-center justify-center p-3 text-center text-xs text-gray-600">Sem foto</div>}
                    {preparada && <span className="absolute left-1 top-1 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">Não salva</span>}
                    {ocupado && <div className="absolute inset-0 flex items-center justify-center bg-white/70"><span className="h-6 w-6 animate-spin rounded-full border-2 border-primary-500 border-t-transparent" /></div>}
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" onClick={() => camera.current?.click()} disabled={ocupado}>Tirar foto</Button>
                        <Button type="button" size="sm" variant="outline" onClick={() => arquivo.current?.click()} disabled={ocupado}>Enviar arquivo</Button>
                        {barcode && <Button type="button" size="sm" variant="outline" onClick={buscarPeloCodigo} disabled={ocupado}>Buscar pelo código de barras</Button>}
                        {atual && !preparada && productId && <Button type="button" size="sm" variant="ghost" className="text-red-600" onClick={excluir} disabled={ocupado}>Excluir foto</Button>}
                    </div>
                    <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden"
                        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) preparar(f, 'camera'); }} />
                    <input ref={arquivo} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif" className="hidden"
                        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) preparar(f, 'manual'); }} />

                    {preparada && (
                        <div className="space-y-2 rounded-lg border border-primary-200 bg-white p-2.5">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-semibold text-gray-600">Enquadramento:</span>
                                {(['inteiro', 'aproximar'] as Enquadramento[]).map((m) => (
                                    <button key={m} type="button" onClick={() => trocarEnquadramento(m)}
                                        className={cn('rounded-md px-2.5 py-1 font-bold', modo === m ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700')}>
                                        {m === 'inteiro' ? 'Produto inteiro' : 'Aproximar'}
                                    </button>
                                ))}
                            </div>
                            <p className="text-[11px] text-gray-500">Original {preparada.larguraOriginal} × {preparada.alturaOriginal} px → {REGRAS_FOTO.lado} × {REGRAS_FOTO.lado} px, {preparada.kb} KB, sem dados de localização.</p>
                            {productId ? (
                                <div className="flex gap-2">
                                    <Button type="button" size="sm" variant="success" onClick={salvar} loading={ocupado}>Salvar foto</Button>
                                    <Button type="button" size="sm" variant="ghost" onClick={() => { setPreparada(null); setOriginal(null); }}>Descartar</Button>
                                </div>
                            ) : <p className="text-[11px] font-semibold text-primary-700">A foto será salva junto com o produto.</p>}
                        </div>
                    )}

                    {sugestoes && sugestoes.length > 0 && (
                        <div className="rounded-lg border border-sky-200 bg-sky-50 p-2.5">
                            <p className="mb-2 text-xs font-semibold text-sky-900">Fotos encontradas pelo código {barcode} — confira se é o mesmo produto:</p>
                            <div className="flex flex-wrap gap-2">
                                {sugestoes.map((s) => (
                                    <button key={s.url} type="button" onClick={() => usarSugestao(s.url)} className="w-28 rounded-lg border border-sky-200 bg-white p-1 text-left hover:border-primary-400">
                                        <img src={s.url} alt={s.nome || 'Sugestão'} className="h-24 w-full object-contain" referrerPolicy="no-referrer" />
                                        <span className="block truncate text-[10px] text-gray-600" title={s.nome}>{s.fonte}</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                    {atual && !preparada && photoCredit && <p className="text-[11px] text-gray-500" data-testid="credito-foto">{photoCredit}</p>}
                    <p className="text-[11px] text-gray-500">JPG, PNG, WebP ou foto do celular · até {REGRAS_FOTO.tamanhoMaximoMB} MB · mínimo {REGRAS_FOTO.resolucaoMinima} × {REGRAS_FOTO.resolucaoMinima} px. A foto fica quadrada sem cortar o produto.</p>
                </div>
            </div>
        </div>
    );
};
