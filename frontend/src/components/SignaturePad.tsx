import React, { useEffect, useImperativeHandle, useRef, forwardRef, useState } from 'react';

export interface SignaturePadHandle { clear: () => void; isEmpty: () => boolean; toDataURL: () => string; }

/** Assinatura na tela (dedo no celular/tablet ou mouse) — sem bibliotecas externas. */
export const SignaturePad = forwardRef<SignaturePadHandle, { height?: number; label?: string }>(({ height = 160, label = 'Assine no quadro abaixo (opcional)' }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const desenhando = useRef(false);
    const [vazio, setVazio] = useState(true);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const dpr = window.devicePixelRatio || 1;
        canvas.width = canvas.offsetWidth * dpr;
        canvas.height = height * dpr;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.scale(dpr, dpr);
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#111827';
    }, [height]);

    const pos = (e: React.PointerEvent) => {
        const r = canvasRef.current!.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const ctx = () => canvasRef.current?.getContext('2d') || null;

    useImperativeHandle(ref, () => ({
        clear: () => {
            const c = canvasRef.current, g = ctx();
            if (c && g) g.clearRect(0, 0, c.width, c.height);
            setVazio(true);
        },
        isEmpty: () => vazio,
        toDataURL: () => (vazio ? '' : canvasRef.current?.toDataURL('image/png') || ''),
    }), [vazio]);

    return (
        <div>
            <div className="mb-1 flex items-center justify-between">
                <span className="text-sm font-semibold text-gray-700">{label}</span>
                <button type="button" onClick={() => { const c = canvasRef.current, g = ctx(); if (c && g) g.clearRect(0, 0, c.width, c.height); setVazio(true); }}
                    className="text-xs font-semibold text-gray-500 hover:text-red-600">Limpar</button>
            </div>
            <div className="relative">
            <canvas
                ref={canvasRef}
                // Papel sempre claro (tinta escura) em qualquer tema: a assinatura salva é a mesma e fica visível no escuro
                style={{ height, touchAction: 'none', backgroundColor: '#ffffff' }}
                className="w-full rounded-xl border-2 border-dashed border-primary-400 shadow-inner"
                onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); desenhando.current = true; const g = ctx(); const { x, y } = pos(e); g?.beginPath(); g?.moveTo(x, y); setVazio(false); }}
                onPointerMove={(e) => { if (!desenhando.current) return; const g = ctx(); const { x, y } = pos(e); g?.lineTo(x, y); g?.stroke(); }}
                onPointerUp={() => { desenhando.current = false; }}
                onPointerLeave={() => { desenhando.current = false; }}
                aria-label="Área para assinatura"
            />
            {vazio && <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm font-semibold text-slate-400" style={{ color: '#94a3b8' }}>✍ Assine aqui com o dedo ou mouse</span>}
            </div>
        </div>
    );
});
SignaturePad.displayName = 'SignaturePad';
