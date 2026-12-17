import React, { useEffect, useState } from 'react';
import { getPublicPatrimony, PublicPatrimony } from '../lib/api';
import { dateBR, dateTimeBR } from '../lib/format';
import logoCAB from '../logo-cab-white.png';
import { categoriaDoBem } from '../lib/patrimonyCategory';
import { CategoryIcon } from '../components/PatrimonyCategory';
import { AssetTimeline } from '../components/AssetTimeline';


const statusStyle: Record<string, string> = {
    'Ativo': 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    'Manutenção': 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    'Inativo': 'bg-slate-500/15 text-slate-300 border-slate-500/30',
    'Baixado': 'bg-rose-500/15 text-rose-300 border-rose-500/30',
};

const Row: React.FC<{ label: string; value?: React.ReactNode }> = ({ label, value }) => (
    <div className="flex flex-col gap-0.5 border-b border-white/10 py-2.5 last:border-0 sm:flex-row sm:items-center sm:gap-4">
        <span className="w-48 shrink-0 text-[11px] font-bold uppercase tracking-widest text-[#94a3b8]">{label}</span>
        <span className="text-sm font-medium text-white break-words">{value || '—'}</span>
    </div>
);

/** Página aberta ao ler o QR Code da plaqueta de patrimônio (sem necessidade de login). */
const PublicPatrimonyView: React.FC = () => {
    const [data, setData] = useState<PublicPatrimony | null>(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const tag = decodeURIComponent(window.location.pathname.split('/public/patrimonio/')[1] || '');
        if (!tag) { setError('Etiqueta inválida.'); setLoading(false); return; }
        getPublicPatrimony(tag)
            .then(setData)
            .catch((e) => setError(e.message))
            .finally(() => setLoading(false));
    }, []);

    if (loading) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-ink-900 to-ink-950">
                <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary-500 border-t-transparent" />
            </div>
        );
    }

    if (error || !data) {
        return (
            <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gradient-to-br from-ink-900 to-ink-950 p-6 text-center">
                <img src={logoCAB} alt="Colégio Americano Batista" className="h-16 w-auto opacity-90" />
                <p className="text-lg font-bold text-white">{error || 'Bem não encontrado.'}</p>
                <p className="max-w-sm text-sm text-[#94a3b8]">Confira o número de tombamento da plaqueta ou procure o setor de patrimônio.</p>
            </div>
        );
    }

    const p = data.patrimony;
    return (
        <div className="min-h-screen bg-gradient-to-br from-ink-900 via-ink-800 to-ink-900 px-4 py-8">
            <div className="mx-auto w-full max-w-2xl">
                <div className="mb-6 flex items-center gap-3">
                    <img src={logoCAB} alt="Colégio Americano Batista" className="h-12 w-auto" />
                    <div>
                        <p className="text-sm font-black uppercase tracking-widest text-white">Colégio Americano Batista</p>
                        <p className="text-xs text-[#94a3b8]">Unidade de Gestão Patrimonial</p>
                    </div>
                </div>

                <div className="overflow-hidden rounded-3xl border border-white/10 bg-white/5 shadow-2xl backdrop-blur">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-primary-700/30 px-5 py-4">
                        <div>
                            <p className="text-[11px] font-bold uppercase tracking-widest text-primary-200">Tombamento</p>
                            <p className="text-3xl font-black tracking-tight text-white">{p.tagNumber}</p>
                        </div>
                        <span className={`rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-wider ${statusStyle[p.status] || statusStyle.Inativo}`}>{p.status}</span>
                    </div>

                    {p.photoUrl && <img src={p.photoUrl} alt={`Foto de ${p.name}`} className="max-h-72 w-full object-cover" data-testid="foto-publica" />}
                    <div className="px-5 py-4">
                        {(() => { const cat = categoriaDoBem({ classification: p.classification, name: p.name }); return (
                            <a href={`/public/patrimonio?categoria=${encodeURIComponent(p.classification || '')}`} className="mb-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold" style={{ color: cat.color, background: `${cat.color}26`, border: `1px solid ${cat.color}55` }} data-testid="categoria-bem">
                                <CategoryIcon cat={cat} className="h-4 w-4" />{cat.label}
                            </a>); })()}
                        <h1 className="text-xl font-bold text-white">{p.name}</h1>
                        {p.description && p.description !== p.name && <p className="mt-1 text-sm text-[#cbd5e1]">{p.description}</p>}
                    </div>

                    <div className="px-5 pb-5">
                        <Row label="Setor" value={p.sectorName} />
                        <Row label="Local" value={p.locationName} />
                        <Row label="Responsável" value={p.responsibleName} />
                        <Row label="Classificação contábil" value={p.classification} />
                        <Row label="Nota fiscal" value={p.invoiceNumber} />
                        <Row label="Data de aquisição" value={dateBR(p.acquisitionDate, { timeZone: 'UTC' })} />
                        {p.quantity > 1 && <Row label="Quantidade" value={`${p.quantity} unidades`} />}
                        {p.notes && <Row label="Observações" value={p.notes} />}
                    </div>

                    {data.history && data.history.length > 0 && (
                        <div className="border-t border-white/10 px-5 py-4" data-testid="historico-publico">
                            <p className="mb-3 text-[11px] font-bold uppercase tracking-widest text-[#94a3b8]">Histórico do bem</p>
                            <div className="rounded-xl bg-white p-3 text-gray-900"><AssetTimeline publico eventos={data.history} /></div>
                        </div>
                    )}
                    {!data.history?.length && data.movements.length > 0 && (
                        <div className="border-t border-white/10 px-5 py-4">
                            <p className="mb-2 text-[11px] font-bold uppercase tracking-widest text-[#94a3b8]">Últimas movimentações</p>
                            <ul className="space-y-2">
                                {data.movements.map((m) => (
                                    <li key={m.id} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-[#e2e8f0]">
                                        <span className="font-semibold">{m.from} → {m.to}</span>
                                        <span className="ml-2 text-xs text-[#94a3b8]">{dateTimeBR(m.createdAt)} · {m.status}</span>
                                        {m.reason && <p className="text-xs italic text-[#94a3b8]">“{m.reason}”</p>}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>

                <a href="/public/patrimonio" className="mt-5 block rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-center text-sm font-bold text-white active:bg-white/10">Consultar outro bem</a>
                <p className="mt-4 text-center text-xs text-[#64748b]">
                    Encontrou este bem fora do local indicado? Avise a Gestão Patrimonial do CAB.
                </p>
            </div>
        </div>
    );
};

export default PublicPatrimonyView;
