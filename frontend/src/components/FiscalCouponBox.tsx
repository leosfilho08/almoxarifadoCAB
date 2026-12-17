import React, { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import jsQR from 'jsqr';
import { parseAccessKey, AccessKeyInfo } from '../lib/api';
import { Button } from './ui/Button';
import { IconSearch, IconUpload, IconCheck, IconAlert, IconX, IconCamera } from './ui/Icons';
import { CameraScanner } from './CameraScanner';
import { cn } from './ui/cn';

interface Props {
    disabled?: boolean;
    accessKey: string;
    onApply: (info: AccessKeyInfo, dayInMonth: string) => void;
    onClear: () => void;
}

/** Lê o QR Code de uma foto do cupom (funciona sem HTTPS, ao contrário da câmera ao vivo). */
export const readQrFromImage = (file: File): Promise<string | null> => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
        const max = 1400;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const found = jsQR(data.data, canvas.width, canvas.height, { inversionAttempts: 'attemptBoth' });
        URL.revokeObjectURL(img.src);
        resolve(found?.data || null);
    };
    img.onerror = () => resolve(null);
    img.src = URL.createObjectURL(file);
});

/**
 * Lançamento rápido de cupom fiscal (NFC-e) e NF-e a partir da CHAVE DE ACESSO:
 * digitada, colada do link do QR Code ou lida de uma foto do cupom.
 * A chave identifica fornecedor (CNPJ), número, série e mês do documento.
 */
export const FiscalCouponBox: React.FC<Props> = ({ disabled, accessKey, onApply, onClear }) => {
    const [text, setText] = useState('');
    const [camera, setCamera] = useState(false);
    const [busy, setBusy] = useState(false);
    const [info, setInfo] = useState<AccessKeyInfo | null>(null);
    const fileRef = useRef<HTMLInputElement>(null);

    const apply = async (raw: string) => {
        if (!raw.trim()) return;
        setBusy(true);
        try {
            const result = await parseAccessKey(raw.trim());
            setInfo(result);
            // A chave traz só ano e mês; usa o dia de hoje quando o mês é o atual
            const hoje = new Date();
            const mesAtual = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
            const dia = result.issueMonth === mesAtual ? String(hoje.getDate()).padStart(2, '0') : '01';
            onApply(result, `${result.issueMonth}-${dia}`);
            if (result.duplicate) toast.error(`Atenção: já existe um lançamento com esta chave (NF ${result.duplicate.invoiceNumber}).`, { duration: 7000 });
            else toast.success(`${result.documentType} reconhecida — confira os dados preenchidos.`);
        } catch (e: any) {
            toast.error(e.message || 'Não foi possível ler a chave.');
        } finally {
            setBusy(false);
        }
    };

    const onPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setBusy(true);
        const id = toast.loading('Lendo o QR Code do cupom...');
        const qr = await readQrFromImage(file);
        toast.dismiss(id);
        setBusy(false);
        if (fileRef.current) fileRef.current.value = '';
        if (!qr) { toast.error('Não consegui ler o QR Code. Aproxime a câmera do código ou digite a chave.'); return; }
        setText(qr);
        apply(qr);
    };

    const limpar = () => { setText(''); setInfo(null); onClear(); };

    return (
        <div className="rounded-2xl border border-primary-200 bg-primary-50/50 p-3 sm:p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-[11px] font-black uppercase tracking-widest text-primary-700">Cupom fiscal / NF-e — preencher pela chave</p>
                {accessKey && <button type="button" onClick={limpar} className="inline-flex items-center gap-1 text-xs font-semibold text-gray-500 hover:text-red-600"><IconX className="h-3.5 w-3.5" />Limpar</button>}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
                <input
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onPaste={(e) => { const v = e.clipboardData.getData('text'); if (v) { setText(v); setTimeout(() => apply(v), 0); } }}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply(text); } }}
                    disabled={disabled || busy}
                    placeholder="Cole o link do QR Code ou digite os 44 dígitos da chave"
                    className="field flex-1 font-mono text-sm"
                    inputMode="numeric"
                    aria-label="Chave de acesso do cupom fiscal"
                />
                <div className="grid grid-cols-2 sm:flex gap-2">
                    <Button type="button" variant="outline" icon={<IconSearch className="h-4 w-4" />} onClick={() => apply(text)} loading={busy} disabled={disabled || !text.trim()}>Ler chave</Button>
                    <Button type="button" variant="outline" icon={<IconCamera className="h-4 w-4" />} onClick={() => setCamera(true)} disabled={disabled || busy}>Câmera</Button>
                    <Button type="button" variant="outline" icon={<IconUpload className="h-4 w-4" />} onClick={() => fileRef.current?.click()} disabled={disabled || busy}>Foto do QR</Button>
                    <CameraScanner open={camera} onClose={() => setCamera(false)} alvo="qr" title="Ler o QR Code do cupom" onResult={(qr) => { setText(qr); apply(qr); }} />
                    <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhoto} />
                </div>
            </div>

            {info && (
                <div className={cn('mt-3 rounded-xl border px-3 py-2 text-sm', info.duplicate ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-emerald-200 bg-emerald-50 text-emerald-900')}>
                    <p className="flex items-center gap-2 font-bold">
                        {info.duplicate ? <IconAlert className="h-4 w-4" /> : <IconCheck className="h-4 w-4" />}
                        {info.documentType} nº {info.number} · série {info.series} · {info.state}
                    </p>
                    <p className="text-xs">
                        CNPJ {info.cnpjFormatted} —{' '}
                        {info.supplier ? <b>{info.supplier.tradeName || info.supplier.name}</b> : <b>fornecedor não cadastrado (cadastre com este CNPJ)</b>}
                        {' · '}emitido em {info.issueMonth.split('-').reverse().join('/')} (confirme o dia)
                    </p>
                    {info.duplicate && <p className="mt-1 text-xs font-semibold">Já existe um lançamento com esta chave — evite duplicar a entrada no estoque.</p>}
                </div>
            )}
            <p className="mt-2 text-[11px] leading-relaxed text-gray-500">
                A chave está impressa no rodapé do cupom e dentro do QR Code. Ela preenche <b>fornecedor, número, série e mês</b> — e cadastra o fornecedor pelo CNPJ quando ele ainda não existe.
                Os <b>itens não vêm na chave</b> (a Receita só libera o detalhe do documento com certificado digital): lance-os abaixo, pelo leitor de código de barras, ou use <b>Importar XML</b>, que traz a nota inteira.
            </p>
        </div>
    );
};
