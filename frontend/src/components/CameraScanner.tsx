import React, { useEffect, useRef, useState } from 'react';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { Alvo, FORMATOS_NATIVOS, aceitarLeitura, cameraDisponivel, limparLeitura } from '../lib/scanner';

interface Props {
    open: boolean;
    onClose: () => void;
    onResult: (codigo: string) => void;
    /** O que se espera ler: código de barras de produto, QR Code ou ambos. */
    alvo?: Alvo;
    title?: string;
    /** Continua lendo depois do primeiro código (contagem de vários itens). */
    continuo?: boolean;
}

const beep = () => {
    try {
        const C = (window as any).AudioContext || (window as any).webkitAudioContext;
        const ctx = new C(); const o = ctx.createOscillator(); const g = ctx.createGain();
        o.frequency.value = 1100; g.gain.value = 0.08; o.connect(g); g.connect(ctx.destination);
        o.start(); setTimeout(() => { o.stop(); ctx.close(); }, 110);
    } catch { /* sem som: tudo bem */ }
    try { navigator.vibrate?.(60); } catch { /* sem vibração */ }
};

/**
 * Leitor por câmera. Usa a leitura nativa do navegador (BarcodeDetector, rápida) quando existe e,
 * quando não existe (iPhone, Firefox), carrega sob demanda a biblioteca ZXing.
 * Exige endereço seguro: em http:// comum o navegador bloqueia a câmera — o aviso explica como resolver.
 */
export const CameraScanner: React.FC<Props> = ({ open, onClose, onResult, alvo = 'todos', title = 'Ler código com a câmera', continuo = false }) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    const [erro, setErro] = useState('');
    const [lanterna, setLanterna] = useState<null | boolean>(null);   // null = sem lanterna
    const trackRef = useRef<MediaStreamTrack | null>(null);
    const seguro = typeof window !== 'undefined' && cameraDisponivel();

    useEffect(() => {
        if (!open || !seguro) return;
        let parar = false;
        let limpar: () => void = () => {};
        let ultimo: { codigo: string; em: number } | null = null;
        setErro(''); setLanterna(null);

        const achou = (texto: string) => {
            const codigo = limparLeitura(texto);
            if (!aceitarLeitura(codigo, ultimo, Date.now())) return;
            ultimo = { codigo, em: Date.now() };
            beep(); onResult(codigo);
            if (!continuo) onClose();
        };
        const prepararLanterna = (stream: MediaStream) => {
            const t = stream.getVideoTracks()[0]; trackRef.current = t;
            if ((t?.getCapabilities?.() as any)?.torch) setLanterna(false);
        };

        (async () => {
            try {
                const Detector = (window as any).BarcodeDetector;
                if (Detector) {
                    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false });
                    if (parar) { stream.getTracks().forEach((t) => t.stop()); return; }
                    const v = videoRef.current!; v.srcObject = stream; await v.play(); prepararLanterna(stream);
                    const det = new Detector({ formats: FORMATOS_NATIVOS[alvo] });
                    let timer = 0;
                    const ler = async () => {
                        if (parar) return;
                        try { const r = await det.detect(v); if (r[0]?.rawValue) achou(r[0].rawValue); } catch { /* quadro sem código */ }
                        timer = window.setTimeout(ler, 140);
                    };
                    ler();
                    limpar = () => { clearTimeout(timer); stream.getTracks().forEach((t) => t.stop()); };
                } else {
                    const { BrowserMultiFormatReader, DecodeHintType, BarcodeFormat } = await import('@zxing/library');
                    if (parar) return;
                    const F = BarcodeFormat as any;
                    const mapa: Record<string, any> = { qr_code: F.QR_CODE, ean_13: F.EAN_13, ean_8: F.EAN_8, upc_a: F.UPC_A, upc_e: F.UPC_E, code_128: F.CODE_128, code_39: F.CODE_39, itf: F.ITF };
                    const hints = new Map(); hints.set(DecodeHintType.POSSIBLE_FORMATS, FORMATOS_NATIVOS[alvo].map((f) => mapa[f]).filter(Boolean));
                    const reader = new BrowserMultiFormatReader(hints, 200);
                    await reader.decodeFromConstraints({ video: { facingMode: { ideal: 'environment' } }, audio: false }, videoRef.current!, (res) => { if (res) achou(res.getText()); });
                    const s = videoRef.current?.srcObject as MediaStream | null; if (s) prepararLanterna(s);
                    limpar = () => reader.reset();
                }
            } catch (e: any) {
                setErro(e?.name === 'NotAllowedError' ? 'A câmera foi bloqueada. Permita o acesso à câmera nas configurações do navegador e abra de novo.'
                    : e?.name === 'NotFoundError' ? 'Este aparelho não tem câmera disponível.' : 'Não foi possível abrir a câmera.');
            }
        })();
        return () => { parar = true; limpar(); trackRef.current = null; };
    }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

    const alternarLanterna = async () => {
        const novo = !lanterna;
        try { await trackRef.current?.applyConstraints({ advanced: [{ torch: novo } as any] }); setLanterna(novo); } catch { /* sem suporte real */ }
    };

    return (
        <Modal isOpen={open} onClose={onClose} size="md" title={title}
            subtitle={alvo === 'barras' ? 'Aponte para o código de barras do produto.' : alvo === 'qr' ? 'Aponte para o QR Code.' : 'Aponte para o código de barras ou QR Code.'}
            footer={<div className="flex justify-between gap-2">
                {lanterna !== null ? <Button variant="outline" onClick={alternarLanterna}>{lanterna ? 'Apagar lanterna' : 'Acender lanterna'}</Button> : <span />}
                <Button variant="outline" onClick={onClose}>Fechar</Button>
            </div>}>
            {!seguro ? (
                <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900" role="alert">
                    <p className="font-bold">A câmera ao vivo precisa de endereço seguro (https).</p>
                    <p>Neste endereço o navegador bloqueia a câmera. Peça ao TI para ativar o HTTPS do sistema (atalho <code>GERAR-CERTIFICADO</code>) e abra pelo endereço <b>https://</b>.</p>
                    <p>Enquanto isso: digite o código, use um leitor USB ou, no cupom fiscal, o botão <b>Foto do QR</b>.</p>
                </div>
            ) : erro ? (
                <p className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm font-semibold text-rose-800" role="alert">{erro}</p>
            ) : (
                <div className="relative overflow-hidden rounded-2xl bg-black">
                    <video ref={videoRef} playsInline muted className="aspect-[4/3] w-full object-cover" />
                    <div className="pointer-events-none absolute inset-[18%] rounded-xl border-2 border-white/80 shadow-[0_0_0_999px_rgba(0,0,0,0.35)]" />
                </div>
            )}
        </Modal>
    );
};
