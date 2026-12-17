import React, { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { IconCamera, IconUpload, IconAlert } from './ui/Icons';
import { CameraScanner } from './CameraScanner';
import { readQrFromImage } from './FiscalCouponBox';
import { lookupCoupon } from '../lib/api';

interface Props { isOpen: boolean; onClose: () => void; onFound: (importData: any) => void }
interface Falha { message: string; motivo?: string; link?: string }

/**
 * Itens do cupom fiscal (NFC-e) a partir do QR Code. O servidor tenta abrir a página pública da SEFAZ;
 * se ela exigir captcha/login ou tiver outro layout, a pessoa abre o link, copia o texto e cola aqui.
 */
export const CouponLookupModal: React.FC<Props> = ({ isOpen, onClose, onFound }) => {
    const [texto, setTexto] = useState('');
    const [busy, setBusy] = useState(false);
    const [falha, setFalha] = useState<Falha | null>(null);
    const [camera, setCamera] = useState(false);
    const fileRef = useRef<HTMLInputElement>(null);

    const buscar = async (valor = texto) => {
        if (!valor.trim()) return;
        setBusy(true); setFalha(null);
        try {
            const dados = await lookupCoupon(valor.trim());
            if (dados.cupomCancelado) toast.error('Atenção: a SEFAZ mostra este cupom como CANCELADO. Confira antes de lançar.', { duration: 9000 });
            else toast.success('Itens do cupom lidos — confira antes de lançar.');
            setTexto(''); onFound(dados);
        } catch (e: any) { setFalha({ message: e.message, motivo: e.data?.motivo, link: e.data?.link }); }
        finally { setBusy(false); }
    };
    const fecharTudo = () => { setTexto(''); setFalha(null); onClose(); };
    const doQr = (qr: string) => { setTexto(qr); buscar(qr); };
    const onPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const f = e.target.files?.[0]; if (fileRef.current) fileRef.current.value = ''; if (!f) return;
        const id = toast.loading('Lendo o QR Code do cupom...'); const qr = await readQrFromImage(f); toast.dismiss(id);
        if (!qr) { toast.error('Não consegui ler o QR Code. Aproxime a câmera do código ou cole o link.'); return; }
        doQr(qr);
    };

    return (
        <Modal isOpen={isOpen} onClose={fecharTudo} title="Itens do cupom fiscal (NFC-e)" subtitle="Leia o QR Code do cupom: o sistema busca os itens na consulta pública da SEFAZ e abre a conferência de entrada." size="lg"
            footer={<><Button variant="outline" onClick={fecharTudo}>Fechar</Button><Button loading={busy} disabled={!texto.trim()} onClick={() => buscar()} data-testid="cupom-buscar">Buscar itens</Button></>}>
            <div className="space-y-4 text-sm" data-testid="cupom-modal">
                <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" icon={<IconCamera className="h-4 w-4" />} disabled={busy} onClick={() => setCamera(true)}>Ler com a câmera</Button>
                    <Button variant="outline" icon={<IconUpload className="h-4 w-4" />} disabled={busy} onClick={() => fileRef.current?.click()}>Foto do QR Code</Button>
                    <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhoto} />
                    <CameraScanner open={camera} onClose={() => setCamera(false)} alvo="qr" title="Ler o QR Code do cupom" onResult={doQr} />
                </div>
                <div>
                    <label htmlFor="cupom-texto" className="mb-1 block text-xs font-semibold text-gray-700">Ou cole o link do QR Code, a chave de 44 números ou o texto da página do cupom</label>
                    <textarea id="cupom-texto" rows={5} className="w-full rounded-lg border border-gray-300 bg-white p-3 font-mono text-xs" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="http://nfce.sefaz.pe.gov.br/nfce-web/consultarNFCe?p=…" />
                </div>
                {falha && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-900" data-testid="cupom-falha" role="alert">
                        <p className="flex items-start gap-2 font-semibold"><IconAlert className="mt-0.5 h-4 w-4 shrink-0" />{falha.message}</p>
                        {['captcha', 'login', 'layout', 'so_chave', 'rede'].includes(falha.motivo || '') && (
                            <ol className="mt-2 list-decimal space-y-1 pl-6 text-xs">
                                <li>{falha.link ? <>Abra <a className="font-bold underline" href={falha.link} target="_blank" rel="noreferrer">a página do cupom</a> no navegador.</> : 'Abra a página do cupom no navegador (pelo QR Code do cupom).'}</li>
                                <li>Selecione tudo (Ctrl+A) e copie (Ctrl+C).</li>
                                <li>Cole acima e clique em <b>Buscar itens</b>.</li>
                            </ol>
                        )}
                    </div>
                )}
                <p className="text-xs text-gray-500">Os itens do cupom vêm sem NCM e sem código de barras; confira os produtos na tela seguinte. Para notas de compra com CNPJ do colégio, use <b>Notas da Receita</b>.</p>
            </div>
        </Modal>
    );
};
