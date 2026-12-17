import React, { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useData } from '../context/DataContext';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { PageHeader, Segmented, EmptyState } from '../components/ui/Common';
import { IconFile, IconPrint, IconSearch } from '../components/ui/Icons';
import { QrBaseNotice } from '../components/QrBaseNotice';
import { useRetiradaTexto } from '../lib/pickupDays';
import { useConfirm } from '../components/ui/ConfirmProvider';
import { qrDataUrl } from '../lib/qr';
import { useQrBaseUrl } from '../lib/publicUrl';
import { normalize } from '../lib/format';
import { FORM_LAYOUTS, FormSheet, formDocument, layoutById, renderFormPages, stockUrl } from '../lib/requestForm';
import logoUrl from '../logo-cab.png';

const BLANK = '__blank';
const KEY_SECTORS = 'gap-reqform-sectors';
const KEY_OPTS = 'gap-reqform-opts';

interface Opts { layout: string; copies: number; qr: boolean; stub: boolean; outline: boolean }
const DEFAULTS: Opts = { layout: 'half', copies: 1, qr: true, stub: true, outline: true };

const lerLocal = <T,>(key: string, fallback: T): T => { try { const v = localStorage.getItem(key); return v ? { ...(fallback as any), ...JSON.parse(v) } : fallback; } catch { return fallback; } };

/**
 * Formulário de pedido de material. Qualquer usuário gera a folha: o professor escreve à mão
 * (nome, material, quantidade) e, se quiser conferir antes o que há disponível, lê o QR Code
 * que abre a consulta de estoque (somente leitura). O almoxarifado lança a folha em "Novo pedido".
 */
const RequestForm: React.FC = () => {
    const { sectors } = useData();
    const confirm = useConfirm();
    const qrBase = useQrBaseUrl();
    const pickupText = useRetiradaTexto();
    const previewRef = useRef<HTMLDivElement>(null);

    const [search, setSearch] = useState('');
    const [opts, setOpts] = useState<Opts>(() => lerLocal(KEY_OPTS, DEFAULTS));
    const [picked, setPicked] = useState<string[] | null>(() => { try { const v = localStorage.getItem(KEY_SECTORS); return v ? JSON.parse(v) : null; } catch { return null; } });
    const [qr, setQr] = useState('');
    const [zoom, setZoom] = useState(0.6);

    const lista = useMemo(() => [...(sectors as any[])].filter((s) => s.isActive !== false).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')), [sectors]);
    const layout = layoutById(opts.layout);
    const set = (patch: Partial<Opts>) => setOpts((o) => { const n = { ...o, ...patch }; localStorage.setItem(KEY_OPTS, JSON.stringify(n)); return n; });

    // Primeira vez: já deixa o primeiro setor marcado para a pré-visualização aparecer
    useEffect(() => { if (picked === null && lista.length) setPicked([lista[0].id]); }, [picked, lista]);
    useEffect(() => { if (picked) localStorage.setItem(KEY_SECTORS, JSON.stringify(picked)); }, [picked]);

    const pickedSet = useMemo(() => new Set(picked || []), [picked]);
    const toggle = (id: string) => setPicked((p) => { const s = new Set(p || []); s.has(id) ? s.delete(id) : s.add(id); return [...s]; });
    const visiveis = useMemo(() => { const q = normalize(search); return q ? lista.filter((s) => normalize(s.name).includes(q)) : lista; }, [lista, search]);

    const escolhidos = useMemo(() => lista.filter((s) => pickedSet.has(s.id)), [lista, pickedSet]);
    // O QR é o mesmo para todos os setores: abre a consulta de estoque
    useEffect(() => {
        let vivo = true;
        qrDataUrl(stockUrl(qrBase.base), 400).then((u) => vivo && setQr(u)).catch(() => vivo && setQr(''));
        return () => { vivo = false; };
    }, [qrBase.base]);

    const sheets = useMemo<FormSheet[]>(() => {
        const out: FormSheet[] = [];
        const n = Math.max(1, Math.min(200, opts.copies || 1));
        const itens: FormSheet[] = [
            ...(pickedSet.has(BLANK) ? [{ sectorName: '', qr }] : []),
            ...escolhidos.map((s) => ({ sectorName: s.name, qr })),
        ];
        for (const it of itens) for (let i = 0; i < n; i++) out.push(it);
        return out;
    }, [pickedSet, escolhidos, qr, opts.copies]);

    const renderOpts = useMemo(() => ({ layout, logoUrl: new URL(logoUrl, window.location.origin).href, showQr: opts.qr, showStub: opts.stub, outline: opts.outline, pickupText }), [layout, opts.qr, opts.stub, opts.outline, pickupText]);
    const result = useMemo(() => renderFormPages(sheets, renderOpts), [sheets, renderOpts]);
    const previewDoc = useMemo(() => formDocument(renderFormPages(sheets.slice(0, result.perPage * 2), renderOpts).html, false), [sheets, renderOpts, result.perPage]);

    useEffect(() => {
        const el = previewRef.current;
        if (!el) return;
        const ro = new ResizeObserver(() => setZoom(Math.min(1.2, (el.clientWidth - 24) / (210 * 3.7795 + 10))));
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    const imprimir = async () => {
        if (!sheets.length) { toast.error('Escolha ao menos um setor.'); return; }
        if (opts.qr && qrBase.isLocal
            && !(await confirm({ title: 'Endereço só funciona neste computador', message: `O QR Code vai apontar para ${qrBase.base}, que só funciona neste computador.\nCelulares não conseguirão abrir.`, confirmLabel: 'Imprimir mesmo assim' }))) return;
        const w = window.open('', '_blank');
        if (!w) { toast.error('Libere pop-ups para imprimir.'); return; }
        w.document.write(formDocument(result.html, true));
        w.document.close();
    };

    return (
        <div className="space-y-5">
            <PageHeader icon={<IconFile className="h-5 w-5" />} title="Formulário de pedido"
                subtitle="Folha para preencher à mão, com QR Code para consultar o estoque pelo celular."
                actions={<Button icon={<IconPrint className="h-4 w-4" />} onClick={imprimir} disabled={!sheets.length} data-testid="imprimir-formulario">Imprimir{result.pages ? ` (${result.pages} folha${result.pages > 1 ? 's' : ''})` : ''}</Button>} />

            <Card className="p-4 text-sm text-gray-600">
                <p><b className="text-gray-800">Como funciona:</b> entregue a folha ao professor ou deixe uma pilha no setor. Ele <b>escreve os materiais</b> e entrega ao almoxarifado, que lança em “Novo pedido”. Antes de escrever, pode <b>ler o QR Code</b> para ver no celular o que há em estoque — é só consulta, não cria pedido.</p>
                {opts.qr && <QrBaseNotice qrBase={qrBase} className="mt-3" />}
            </Card>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <Card className="xl:col-span-3 flex flex-col">
                    <CardHeader title="1. Setores" subtitle={`${pickedSet.size} escolhido(s)`}
                        actions={<div className="flex gap-1">
                            <Button size="sm" variant="outline" onClick={() => setPicked([...lista.map((s) => s.id)])} disabled={!lista.length}>Todos</Button>
                            <Button size="sm" variant="ghost" onClick={() => setPicked([])}>Limpar</Button>
                        </div>} />
                    <div className="p-4 pb-2"><Input placeholder="Buscar setor..." value={search} onChange={(e) => setSearch(e.target.value)} icon={<IconSearch />} /></div>
                    <ul className="max-h-[52vh] overflow-y-auto divide-y divide-gray-100 border-t border-gray-100" data-testid="lista-setores-form">
                        <li>
                            <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-gray-50">
                                <input type="checkbox" className="h-4 w-4 accent-primary-600" checked={pickedSet.has(BLANK)} onChange={() => toggle(BLANK)} data-testid="setor-em-branco" />
                                <span className="min-w-0 flex-1"><span className="block font-semibold text-gray-900">Em branco</span><span className="block text-xs text-gray-500">Setor escrito à mão</span></span>
                            </label>
                        </li>
                        {visiveis.map((s) => (
                            <li key={s.id} data-testid="setor-form">
                                <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-gray-50">
                                    <input type="checkbox" className="h-4 w-4 accent-primary-600" checked={pickedSet.has(s.id)} onChange={() => toggle(s.id)} aria-label={`Escolher ${s.name}`} />
                                    <span className="min-w-0 flex-1"><span className="block font-semibold text-gray-900 break-words">{s.name}</span></span>
                                </label>
                            </li>
                        ))}
                        {!visiveis.length && <li className="px-4 py-6 text-center text-sm text-gray-500">Nenhum setor encontrado.</li>}
                    </ul>
                </Card>

                <Card className="xl:col-span-3 flex flex-col">
                    <CardHeader title="2. Ajuste" subtitle="Tamanho e o que vai na folha" />
                    <div className="space-y-4 p-4">
                        <div>
                            <p className="field-label">Formulários por folha (A4)</p>
                            <Segmented value={opts.layout} onChange={(v) => set({ layout: v })} className="w-full" options={FORM_LAYOUTS.map((l) => ({ value: l.id, label: <span data-testid={`layout-${l.id}`}>{l.label}</span> }))} />
                            <p className="mt-1.5 text-xs text-gray-500">{layout.hint}</p>
                        </div>
                        <Input label="Cópias de cada setor" type="number" min={1} max={200} value={opts.copies} onChange={(e) => set({ copies: Math.max(1, Math.min(200, Number(e.target.value) || 1)) })} data-testid="copias-form" />
                        <div className="space-y-2.5 text-sm text-gray-700">
                            <label className="flex items-start gap-2"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-primary-600" checked={opts.qr} onChange={(e) => set({ qr: e.target.checked })} data-testid="opt-qr" />
                                <span><b>QR Code do estoque</b> — consulta pelo celular, sem senha</span></label>
                            <label className="flex items-start gap-2"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-primary-600" checked={opts.stub} onChange={(e) => set({ stub: e.target.checked })} data-testid="opt-canhoto" />
                                <span><b>Canhoto</b> destacável para o solicitante guardar</span></label>
                            <label className="flex items-start gap-2"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-primary-600" checked={opts.outline} onChange={(e) => set({ outline: e.target.checked })} />
                                <span>Linha de corte (papel comum)</span></label>
                        </div>
                    </div>
                </Card>

                <Card className="xl:col-span-6 flex flex-col">
                    <CardHeader title="3. Pré-visualização" subtitle={sheets.length ? `${sheets.length} formulário(s) em ${result.pages} folha(s)${result.pages > 2 ? ' · mostrando as 2 primeiras' : ''}` : 'Tamanho real proporcional'}
                        actions={<Button size="sm" icon={<IconPrint className="h-4 w-4" />} onClick={imprimir} disabled={!sheets.length}>Imprimir</Button>} />
                    <div ref={previewRef} className="paper flex-1 min-h-[420px] bg-gray-200">
                        {sheets.length ? (
                            <iframe title="Pré-visualização do formulário" data-testid="previa-formulario" className="h-[75vh] w-full border-0 bg-[#e5e7eb]"
                                srcDoc={previewDoc.replace('<body>', `<body style="zoom:${zoom.toFixed(3)}">`)} />
                        ) : (
                            <EmptyState title="A pré-visualização aparece aqui" description="Escolha um ou mais setores (ou “Em branco”)." icon={<IconFile className="h-7 w-7" />} className="py-24" />
                        )}
                    </div>
                </Card>
            </div>
        </div>
    );
};

export default RequestForm;
