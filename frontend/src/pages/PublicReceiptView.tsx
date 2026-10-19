import React, { useEffect, useRef, useState } from 'react';
import { getPublicReceipt, confirmPublicReceipt, DigitalReceipt } from '../lib/api';
import { dateTimeBR } from '../lib/format';
import { SignaturePad, SignaturePadHandle } from '../components/SignaturePad';
import logoCAB from '../logo-cab-white.png';

/** Confirmação de recebimento pelo celular de quem retirou — substitui a assinatura em papel. */
const PublicReceiptView: React.FC = () => {
    const token = decodeURIComponent(window.location.pathname.split('/receber/')[1] || '');
    const [recibo, setRecibo] = useState<DigitalReceipt | null>(null);
    const [erro, setErro] = useState('');
    const [nome, setNome] = useState(() => localStorage.getItem('gap-solicitante') || '');
    const [enviando, setEnviando] = useState(false);
    const [ok, setOk] = useState(false);
    const assinatura = useRef<SignaturePadHandle>(null);

    useEffect(() => {
        getPublicReceipt(token).then((r) => { setRecibo(r); setOk(!!r.receipt); }).catch((e) => setErro(e.message));
    }, [token]);

    const confirmar = async () => {
        if (nome.trim().length < 3) { setErro('Escreva o seu nome.'); return; }
        setErro(''); setEnviando(true);
        try {
            const r = await confirmPublicReceipt(token, nome.trim(), assinatura.current?.toDataURL());
            localStorage.setItem('gap-solicitante', nome.trim());
            setRecibo(r.receipt); setOk(true);
        } catch (e: any) { setErro(e.message); } finally { setEnviando(false); }
    };

    if (erro && !recibo) {
        return (
            <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#0f172a] p-6 text-center">
                <img src={logoCAB} alt="Colégio Americano Batista" className="h-16 w-auto" />
                <p className="text-lg font-bold text-white">{erro}</p>
            </div>
        );
    }
    if (!recibo) return <div className="flex min-h-screen items-center justify-center bg-[#0f172a]"><div className="h-10 w-10 animate-spin rounded-full border-4 border-primary-500 border-t-transparent" /></div>;

    return (
        <div className="min-h-screen bg-gray-100 pb-8">
            <header className="bg-primary-800 px-4 py-4 text-white">
                <div className="mx-auto flex max-w-xl items-center gap-3">
                    <img src={logoCAB} alt="Colégio Americano Batista" className="h-10 w-auto" />
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-widest text-white/70">Recibo de material</p>
                        <p className="text-lg font-black leading-tight">Pedido #{recibo.protocol}</p>
                    </div>
                </div>
            </header>

            <main className="mx-auto max-w-xl space-y-4 p-4">
                <div className="rounded-2xl border border-gray-200 bg-white p-4">
                    <p className="text-sm text-gray-500">Setor</p>
                    <p className="font-bold text-gray-900">{recibo.sectorName}</p>
                    <ul className="mt-3 divide-y divide-gray-100 border-t border-gray-100">
                        {recibo.items.map((i, k) => (
                            <li key={k} className="flex justify-between gap-3 py-2 text-sm">
                                <span className="text-gray-800">{i.name}</span>
                                <span className="font-bold text-gray-900 whitespace-nowrap">{i.quantity} {i.unit}</span>
                            </li>
                        ))}
                    </ul>
                    <p className="mt-3 text-xs text-gray-500">
                        Autorizado em {dateTimeBR(recibo.authorizedAt)}{recibo.authorizedByName ? ` por ${recibo.authorizedByName}` : ''}
                        {recibo.deliveredAt ? ` · entregue em ${dateTimeBR(recibo.deliveredAt)}${recibo.deliveredByName ? ` por ${recibo.deliveredByName}` : ''}` : ''}
                    </p>
                </div>

                {ok && recibo.receipt ? (
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center">
                        <div className="mx-auto mb-2 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/20 text-4xl">✓</div>
                        <p className="text-lg font-black text-emerald-900">Recebimento confirmado</p>
                        <p className="text-sm text-emerald-800">Por <b>{recibo.receipt.confirmedByName}</b> em {dateTimeBR(recibo.receipt.confirmedAt)}</p>
                        <p className="mt-2 text-xs text-emerald-700">Registro guardado no sistema — não é preciso assinar papel.</p>
                    </div>
                ) : (
                    <div className="rounded-2xl border border-gray-200 bg-white p-4 space-y-4">
                        <p className="text-sm text-gray-600">Confirme que você recebeu os materiais acima. Isso substitui a assinatura no papel.</p>
                        <label className="block">
                            <span className="text-sm font-bold text-gray-700">Seu nome *</span>
                            <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome de quem está recebendo"
                                className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-3 text-base text-gray-900 focus:border-primary-500 focus:outline-none" />
                        </label>
                        <SignaturePad ref={assinatura} />
                        {erro && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{erro}</p>}
                        <button onClick={confirmar} disabled={enviando}
                            className="w-full rounded-2xl bg-emerald-700 px-4 py-4 text-lg font-black text-white disabled:opacity-50">
                            {enviando ? 'Confirmando...' : 'Confirmar recebimento'}
                        </button>
                    </div>
                )}
            </main>
        </div>
    );
};

export default PublicReceiptView;
