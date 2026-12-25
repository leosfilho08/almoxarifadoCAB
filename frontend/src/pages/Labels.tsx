import React, { useEffect, useMemo, useRef, useState } from 'react';
import { produtoTexto } from '../lib/search';
import toast from 'react-hot-toast';
import { useData } from '../context/DataContext';
import { Product, OrderStatus, UnitType, StorageLocation } from '../types';
import { StorageLocationEditor } from '../components/StorageLocationEditor';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { PageHeader, Segmented, EmptyState, useDebounced } from '../components/ui/Common';
import { IconTag, IconSearch, IconPrint, IconTrash, IconPlus, IconBox, IconBuilding, IconFile } from '../components/ui/Icons';
import { cn } from '../components/ui/cn';
import { useConfirm } from '../components/ui/ConfirmProvider';
import { orderNo } from '../lib/orders';
import { normalize, shortId, refId, refName, plural } from '../lib/format';
import { stockEquivalent, isFractionable } from '../lib/units';
import { qrDataUrl } from '../lib/qr';
import { useQrBaseUrl, isLocalUrl } from '../lib/publicUrl';
import { categoriaDoBem, iconeSvg, CATEGORIAS } from '../lib/patrimonyCategory';
import { CategoryIcon } from '../components/PatrimonyCategory';
import { Modal } from '../components/ui/Modal';
import { IconAlert, IconCheck, IconEdit } from '../components/ui/Icons';
import { LABEL_FORMATS, LabelData, renderLabelPages, labelDocument, printLabels } from '../lib/labels';

type Mode = 'shelf' | 'product' | 'plate' | 'patrimony' | 'storage';
type QtyMode = 'stock' | 'custom' | 'blank';
interface Picked { id: string; copies: number; qty?: string; location?: string; }

const DEFAULT_FORMAT: Record<Mode, string> = { shelf: 'a4-2x7', product: 'a4-3x7', plate: 'a4-plate', patrimony: 'colacril-ca4356', storage: 'a4-2x4' };
const CALIB_KEY = 'gap-label-calibration';

/** Abreviação da unidade para caber na etiqueta. */
const unitShort = (u?: string) => {
    const map: Record<string, string> = { unidade: 'UND', unidades: 'UND', un: 'UND', und: 'UND', pacote: 'PCT', caixa: 'CX', resma: 'RESMA', rolo: 'ROLO', litro: 'L', mililitro: 'ML', metro: 'M', quilo: 'KG', quilograma: 'KG', grama: 'G', galão: 'GL', galao: 'GL', frasco: 'FR', par: 'PAR', peça: 'PÇ', peca: 'PÇ', folha: 'FL', kit: 'KIT', saco: 'SC', fardo: 'FD', bloco: 'BL' };
    const k = (u || '').trim().toLowerCase();
    return map[k] || (u || 'UND').toUpperCase().slice(0, 6);
};

const Labels: React.FC = () => {
    const confirm = useConfirm();
    const { products, categories, orders, sectors, patrimonies, patrimonySectors, patrimonyLocations, storageLocations, markPatrimonyLabelsPrinted } = useData();
    const [mode, setMode] = useState<Mode>('shelf');
    const [picked, setPicked] = useState<Picked[]>([]);
    const [search, setSearch] = useState('');
    const [category, setCategory] = useState('all');
    const [patCategory, setPatCategory] = useState('all');   // categoria do bem (ícone) no modo Patrimônio
    const [stockFilter, setStockFilter] = useState<'all' | 'in' | 'out'>('in');
    const [location, setLocation] = useState('all');
    const [patSector, setPatSector] = useState('all');                 // setor do bem (modo Patrimônio)
    const [printState, setPrintState] = useState<'all' | 'pending' | 'done'>('all');   // etiqueta ainda não impressa / já impressa
    const [awaitingMark, setAwaitingMark] = useState<string[]>([]);      // bens impressos agora, à espera de "marcar como impressas"
    const [formatId, setFormatId] = useState(DEFAULT_FORMAT.shelf);
    const [qtyMode, setQtyMode] = useState<QtyMode>('stock');
    const [shelfLocation, setShelfLocation] = useState('');
    const [opts, setOpts] = useState({ qr: false, category: true, ref: true, description: false, logo: true, outline: false, showCount: true, listItems: false });
    const [orderId, setOrderId] = useState('');
    const [sectorId, setSectorId] = useState('');
    const [startAt, setStartAt] = useState(1);
    const [calib, setCalib] = useState<Record<string, { top: number; left: number }>>(() => { try { return JSON.parse(localStorage.getItem(CALIB_KEY) || '{}'); } catch { return {}; } });
    const [labels, setLabels] = useState<LabelData[]>([]);
    const [building, setBuilding] = useState(false);
    const previewRef = useRef<HTMLDivElement>(null);
    const [zoom, setZoom] = useState(0.5);
    const q = useDebounced(normalize(search), 150);
    const qrBase = useQrBaseUrl();
    const [editor, setEditor] = useState<{ open: boolean; local: StorageLocation | null }>({ open: false, local: null });   // criar/editar armário ou prateleira
    const [qrModal, setQrModal] = useState(false);
    const [qrDraft, setQrDraft] = useState('');

    const format = LABEL_FORMATS.find((f) => f.id === formatId) || LABEL_FORMATS[0];
    const offset = calib[format.id] || { top: 0, left: 0 };
    useEffect(() => { localStorage.setItem(CALIB_KEY, JSON.stringify(calib)); }, [calib]);

    const changeMode = (m: Mode) => { setMode(m); setPicked([]); setFormatId(DEFAULT_FORMAT[m]); setOrderId(''); setStartAt(1); setSearch(''); setPatCategory('all'); setPatSector('all'); setPrintState('all'); setAwaitingMark([]); setOpts((o) => ({ ...o, qr: m !== 'shelf', category: m === 'patrimony' ? false : true })); };

    const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
    const patById = useMemo(() => new Map(patrimonies.map((p) => [p.id, p])), [patrimonies]);
    const pickedIds = useMemo(() => new Set(picked.map((p) => p.id)), [picked]);

    // ── Fontes de itens conforme o modo ─────────────────────────────────────
    const productList = useMemo(() => products
        .filter((p) => p.isActive !== false)
        .filter((p) => category === 'all' || p.category?.id === category)
        .filter((p) => stockFilter === 'all' || (stockFilter === 'in' ? stockEquivalent(p) > 0 : stockEquivalent(p) <= 0))
        .filter((p) => !q || produtoTexto(p, shortId(p.id)).includes(q))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true })), [products, category, stockFilter, q]);

    const categoryList = useMemo(() => {
        const count = new Map<string, number>();
        products.filter((p) => p.isActive !== false).forEach((p) => p.category?.id && count.set(p.category.id, (count.get(p.category.id) || 0) + 1));
        return categories.map((c) => ({ ...c, count: count.get(c.id) || 0 }))
            .filter((c) => !q || normalize(c.name).includes(q))
            .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    }, [categories, products, q]);

    const patList = useMemo(() => patrimonies
        .filter((p) => location === 'all' || refId(p.location) === location)
        .filter((p) => patCategory === 'all' || categoriaDoBem(p).key === patCategory)
        .filter((p) => patSector === 'all' || refId(p.sector) === patSector)
        .filter((p) => printState === 'all' || (printState === 'done' ? !!p.labelPrintedAt : !p.labelPrintedAt))
        .filter((p) => !q || normalize(`${p.tagNumber} ${p.name} ${refName(p.location, '')} ${refName(p.sector, '')}`).includes(q))
        .sort((a, b) => a.tagNumber.localeCompare(b.tagNumber, 'pt-BR', { numeric: true })), [patrimonies, location, patCategory, patSector, printState, q]);
    const patPendentes = useMemo(() => patrimonies.filter((p) => !p.labelPrintedAt).length, [patrimonies]);
    const patCategoriasPresentes = useMemo(() => { const k = new Set(patrimonies.map((p) => categoriaDoBem(p).key)); return CATEGORIAS.filter((c) => k.has(c.key)); }, [patrimonies]);

    // Armários e prateleiras (modo Local): com a quantidade de itens ATUAL de cada um
    const itensPorLocal = useMemo(() => {
        const m = new Map<string, Product[]>();
        for (const p of products) if (p.isActive !== false && p.storageLocation) { const a = m.get(p.storageLocation) || []; a.push(p); m.set(p.storageLocation, a); }
        return m;
    }, [products]);
    const storageList = useMemo(() => storageLocations
        .filter((l) => !q || normalize(`${l.name} ${l.kind} ${l.note || ''}`).includes(q))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true })), [storageLocations, q]);
    const storageById = useMemo(() => new Map(storageLocations.map((l) => [l.id, l])), [storageLocations]);

    const sourceCount = mode === 'plate' ? categoryList.length : mode === 'patrimony' ? patList.length : mode === 'storage' ? storageList.length : productList.length;

    const toggle = (id: string) => setPicked((prev) => (prev.some((p) => p.id === id) ? prev.filter((p) => p.id !== id) : [...prev, { id, copies: 1 }]));
    const update = (id: string, patch: Partial<Picked>) => setPicked((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    const addAll = () => {
        const ids = mode === 'plate' ? categoryList.map((c) => c.id) : mode === 'patrimony' ? patList.map((p) => p.id) : mode === 'storage' ? storageList.map((l) => l.id) : productList.map((p) => p.id);
        setPicked((prev) => [...prev, ...ids.filter((id) => !prev.some((p) => p.id === id)).map((id) => ({ id, copies: 1 }))]);
    };

    // Carregar itens de um pedido autorizado (modo produto)
    const recentOrders = useMemo(() => orders.filter((o) => o.status === OrderStatus.Authorized).slice(0, 60), [orders]);
    const loadOrder = (id: string) => {
        setOrderId(id);
        const o = orders.find((x) => x.id === id);
        if (!o) return;
        setSectorId(o.sectorId?.id || '');
        setPicked(o.items.filter((i) => i.productId).map((i) => ({ id: i.productId.id, copies: (i.unitType as UnitType) === 'fraction' ? 1 : Math.min(i.quantity, 200) })));
        toast.success(`Itens do pedido ${orderNo(o)} carregados.`);
    };

    // ── Construção das etiquetas (com QR Codes gerados localmente) ─────────
    useEffect(() => {
        let alive = true;
        const build = async () => {
            setBuilding(true);
            const origin = qrBase.base; // nunca "localhost": ver lib/publicUrl.ts
            const out: LabelData[] = [];
            const sectorName = sectors.find((s) => s.id === sectorId)?.name;
            for (const item of picked) {
                const copies = Math.max(1, Math.min(500, item.copies || 1));
                let d: LabelData | null = null;
                if (mode === 'product' || mode === 'shelf') {
                    const p = productById.get(item.id);
                    if (!p) continue;
                    const url = `${origin}/public/label/${p.id}${mode === 'product' && orderId ? `?orderId=${orderId}` : ''}`;
                    const qr = opts.qr ? await qrDataUrl(url, 220) : undefined;
                    if (mode === 'product') {
                        d = { kind: 'product', title: p.name, subtitle: opts.description ? p.description : undefined, category: opts.category ? p.category?.name : undefined,
                            code: opts.ref ? shortId(p.id) : undefined, extra: sectorName ? `Destino: ${sectorName}` : undefined, qr };
                    } else {
                        const qtyValue = qtyMode === 'blank' ? undefined
                            : qtyMode === 'custom' ? (item.qty ?? String(p.quantity))
                                : String(p.quantity);
                        const loose = qtyMode === 'stock' && isFractionable(p) && p.looseQuantity ? ` + ${p.looseQuantity} ${unitShort(p.fractionUnit)}` : '';
                        d = { kind: 'shelf', title: p.name, category: opts.category ? (p.category?.name || 'Sem categoria') : 'ALMOXARIFADO CAB', code: opts.ref ? `REF ${shortId(p.id)}` : undefined,
                            qty: qtyValue, unit: qtyValue !== undefined ? unitShort(p.unit) : undefined,
                            location: [item.location || shelfLocation || (p.storageLocation ? storageById.get(p.storageLocation)?.name : ''), loose.trim() ? `Avulsas:${loose}` : ''].filter(Boolean).join(' · ') || undefined, qr };
                    }
                } else if (mode === 'storage') {
                    const l = storageById.get(item.id);
                    if (!l) continue;
                    // O QR guarda só o id do local: continua valendo mesmo quando os itens do armário mudam
                    const qr = await qrDataUrl(`${origin}/public/local/${l.id}`, 260);
                    const nomes = (itensPorLocal.get(l.id) || []).map((p) => p.name).sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
                    d = { kind: 'storage', title: l.name, category: l.kind.toUpperCase(), qr,
                        extra: opts.showCount ? `${nomes.length} ${nomes.length === 1 ? 'item' : 'itens'}` : (l.note || undefined),
                        items: opts.listItems ? nomes : undefined };
                } else if (mode === 'plate') {
                    const c = categoryList.find((x) => x.id === item.id) || categories.find((x) => x.id === item.id);
                    if (!c) continue;
                    const count = products.filter((p) => p.isActive !== false && p.category?.id === c.id).length;
                    d = { kind: 'plate', title: c.name, location: item.location || shelfLocation || undefined, extra: opts.showCount ? `${count} ${count === 1 ? 'produto' : 'produtos'}` : undefined };
                } else {
                    const p = patById.get(item.id);
                    if (!p) continue;
                    // Link para a página pública do bem (pelo nº da etiqueta: continua válido mesmo após restaurar backup ou reimportar)
                    const qr = opts.qr ? await qrDataUrl(`${origin}/public/patrimonio/${encodeURIComponent(p.tagNumber)}`, 220) : undefined;
                    const cat = categoriaDoBem(p);
                    // Só dados permanentes na plaqueta: o local muda, então por padrão ele NÃO é impresso (o QR mostra o atual)
                    d = { kind: 'patrimony', title: p.name, code: p.tagNumber, category: cat.label.toUpperCase(), categoryIcon: iconeSvg(cat, 24, '#000'), location: opts.category ? refName(p.location, '') : undefined, qr };
                }
                if (d) for (let i = 0; i < copies; i++) out.push(d);
            }
            if (alive) { setLabels(out); setBuilding(false); }
        };
        const t = setTimeout(build, 120);
        return () => { alive = false; clearTimeout(t); };
    }, [picked, mode, opts, qtyMode, shelfLocation, orderId, sectorId, productById, patById, categoryList, categories, products, sectors, qrBase.base, storageById, itensPorLocal]);

    const renderOpts = { format, offsetTop: offset.top, offsetLeft: offset.left, startAt, outline: opts.outline, showLogo: opts.logo };
    const result = useMemo(() => renderLabelPages(labels, renderOpts), [labels, format, offset.top, offset.left, startAt, opts.outline, opts.logo]); // eslint-disable-line
    const previewDoc = useMemo(() => {
        // Pré-visualização limitada às 3 primeiras folhas (rápida mesmo com centenas de etiquetas)
        const limited = renderLabelPages(labels.slice(0, Math.max(0, result.perPage * 3 - (startAt - 1))), renderOpts);
        return labelDocument(limited.html, format, false);
    }, [labels, result.perPage, format, offset.top, offset.left, startAt, opts.outline, opts.logo]); // eslint-disable-line

    // Zoom da pré-visualização acompanha a largura do painel
    useEffect(() => {
        const el = previewRef.current;
        if (!el) return;
        const ro = new ResizeObserver(() => setZoom(Math.min(1.2, (el.clientWidth - 24) / (format.pageW * 3.7795 + 10))));
        ro.observe(el);
        return () => ro.disconnect();
    }, [format.pageW]);

    const usesQrLink = mode === 'storage' || (opts.qr && (mode === 'product' || mode === 'shelf' || mode === 'patrimony'));
    const print = async () => {
        if (!labels.length) { toast.error('Selecione ao menos um item.'); return; }
        if (usesQrLink && qrBase.isLocal && !(await confirm({ title: 'Endereço só funciona neste computador', message: `O QR Code vai apontar para ${qrBase.base}, que só funciona neste computador.\nOutros aparelhos não conseguirão abrir.`, confirmLabel: 'Imprimir mesmo assim' }))) return;
        printLabels(result.html, format);
        if (mode === 'patrimony') setAwaitingMark(picked.map((x) => x.id).filter((id) => patById.has(id)));
    };
    const marcarImpressas = async () => {
        try { await markPatrimonyLabelsPrinted(awaitingMark); toast.success(`${awaitingMark.length} etiqueta(s) marcada(s) como impressas.`); setAwaitingMark([]); } catch { /* o aviso de erro já foi exibido */ }
    };

    const setOffset = (k: 'top' | 'left', v: number) => setCalib({ ...calib, [format.id]: { ...offset, [k]: Math.max(-10, Math.min(10, v)) } });

    // ── Interface ─────────────────────────────────────────────────────────
    const nameOf = (id: string) => mode === 'plate' ? (categories.find((c) => c.id === id)?.name || '—')
        : mode === 'patrimony' ? `${patById.get(id)?.tagNumber} · ${patById.get(id)?.name}` : mode === 'storage' ? (storageById.get(id)?.name || '—') : productById.get(id)?.name || '—';

    const modeInfo: Record<Mode, { title: string; desc: string }> = {
        storage: { title: 'Armários e prateleiras', desc: 'Cartão com QR Code para fixar no armário ou na prateleira. Ao ler, o celular mostra tudo o que está guardado ali (com saldo) — a lista acompanha o cadastro, então a etiqueta nunca precisa ser trocada.' },
        shelf: { title: 'Prateleira', desc: 'Nome do produto em letras grandes, categoria e quantidade (ex.: DETERGENTE NEUTRO · 4 UND) para fixar na prateleira.' },
        product: { title: 'Produto (QR Code)', desc: 'Identificação do item com QR Code — ao ler, abre a ficha pública do produto (e do pedido, se escolhido).' },
        plate: { title: 'Placa de categoria', desc: 'Placa grande com o nome da categoria para o topo da estante (ex.: LIMPEZA · Estante 3).' },
        patrimony: { title: 'Patrimônio', desc: 'Plaqueta permanente: tombamento, nome, categoria com ícone e QR Code. O QR abre a ficha pública com local, setor e responsável SEMPRE atualizados — por isso a plaqueta não precisa ser trocada quando o bem muda de lugar.' },
    };

    return (
        <div className="space-y-5">
            <PageHeader title="Etiquetas" icon={<IconTag />} subtitle="Etiquetas de prateleira, produtos, placas de categoria e patrimônio — com pré-visualização em tamanho real."
                actions={<Button icon={<IconPrint className="h-4 w-4" />} onClick={print} disabled={!labels.length} loading={building && !!picked.length}>Imprimir {labels.length ? `(${labels.length})` : ''}</Button>} />

            <Card className="p-4">
                <Segmented value={mode} onChange={changeMode} options={[
                    { value: 'shelf', label: <span className="inline-flex items-center gap-1.5"><IconBox className="h-4 w-4" />Prateleira</span> },
                    { value: 'product', label: <span className="inline-flex items-center gap-1.5"><IconTag className="h-4 w-4" />Produto (QR)</span> },
                    { value: 'storage', label: <span className="inline-flex items-center gap-1.5" data-testid="modo-armarios"><IconBox className="h-4 w-4" />Armários e prateleiras</span> },
                    { value: 'plate', label: <span className="inline-flex items-center gap-1.5"><IconFile className="h-4 w-4" />Placa de categoria</span> },
                    { value: 'patrimony', label: <span className="inline-flex items-center gap-1.5"><IconBuilding className="h-4 w-4" />Patrimônio</span> },
                ]} />
                <p className="mt-3 text-sm text-gray-600">{modeInfo[mode].desc}</p>
                {usesQrLink && (
                    <div className={cn('mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-3 py-2 text-sm',
                        qrBase.isLocal ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800')}>
                        {qrBase.isLocal ? <IconAlert className="h-4 w-4" /> : <IconCheck className="h-4 w-4" />}
                        <span>O QR Code abrirá: <b className="font-mono">{qrBase.base}</b>
                            <span className="ml-1 text-xs opacity-80">({qrBase.source === 'manual' ? 'definido por você' : qrBase.source === 'env' ? 'PUBLIC_URL do servidor' : qrBase.source === 'browser' ? 'endereço atual' : qrBase.source === 'auto' ? 'IP detectado do servidor' : 'somente este computador'})</span>
                        </span>
                        {qrBase.isLocal && <span className="text-xs">Outros aparelhos não conseguirão abrir. Defina o IP do servidor.</span>}
                        <button onClick={() => { setQrDraft(qrBase.base); setQrModal(true); }} className="ml-auto inline-flex items-center gap-1 text-xs font-bold underline-offset-2 hover:underline"><IconEdit className="h-3.5 w-3.5" />Alterar</button>
                    </div>
                )}
            </Card>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                {/* 1. Escolha dos itens */}
                <Card className="xl:col-span-4 flex flex-col">
                    <CardHeader title="1. Escolha os itens" subtitle={sourceCount === 1 ? '1 disponível' : `${sourceCount} disponíveis`} actions={<Button size="sm" variant="outline" icon={<IconPlus className="h-4 w-4" />} onClick={addAll} disabled={!sourceCount}>Todos</Button>} />
                    <div className="space-y-2 p-4 pb-2">
                        <Input placeholder={mode === 'plate' ? 'Buscar categoria...' : mode === 'storage' ? 'Buscar armário ou prateleira...' : mode === 'patrimony' ? 'Buscar por etiqueta, nome ou local...' : 'Buscar produto...'} value={search} onChange={(e) => setSearch(e.target.value)} icon={<IconSearch />} />
                        {(mode === 'shelf' || mode === 'product') && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2 gap-2">
                                <Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Categoria">
                                    <option value="all">Todas as categorias</option>
                                    {[...categories].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                                </Select>
                                <Select value={stockFilter} onChange={(e) => setStockFilter(e.target.value as any)} aria-label="Estoque">
                                    <option value="in">Com estoque</option>
                                    <option value="out">Sem estoque</option>
                                    <option value="all">Todos</option>
                                </Select>
                            </div>
                        )}
                        {mode === 'storage' && (
                            <Button className="w-full" icon={<IconPlus className="h-4 w-4" />} onClick={() => setEditor({ open: true, local: null })} data-testid="novo-local">Novo armário ou prateleira</Button>
                        )}
                        {mode === 'patrimony' && (
                            <Select value={location} onChange={(e) => setLocation(e.target.value)} aria-label="Local">
                                <option value="all">Todos os locais</option>
                                {patrimonyLocations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                            </Select>
                        )}
                        {mode === 'patrimony' && (
                            <Select value={patSector} onChange={(e) => setPatSector(e.target.value)} aria-label="Setor do bem">
                                <option value="all">Todos os setores</option>
                                {[...patrimonySectors].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                            </Select>
                        )}
                        {mode === 'patrimony' && (
                            <div className="space-y-2">
                                <Segmented value={printState} onChange={(v) => setPrintState(v as any)} options={[
                                    { value: 'all', label: 'Todas' },
                                    { value: 'pending', label: `A imprimir (${patPendentes})` },
                                    { value: 'done', label: 'Já impressas' },
                                ]} />
                            </div>
                        )}
                        {mode === 'patrimony' && (
                            <Select value={patCategory} onChange={(e) => setPatCategory(e.target.value)} aria-label="Categoria do bem">
                                <option value="all">Todas as categorias</option>
                                {patCategoriasPresentes.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                            </Select>
                        )}
                        {mode === 'product' && (
                            <Select value={orderId} onChange={(e) => loadOrder(e.target.value)} aria-label="Carregar pedido">
                                <option value="">Carregar itens de um pedido autorizado...</option>
                                {recentOrders.map((o) => <option key={o.id} value={o.id}>{orderNo(o)} · {o.sectorId?.name} · {new Date(o.authorizedAt || o.createdAt).toLocaleDateString('pt-BR')}</option>)}
                            </Select>
                        )}
                    </div>
                    <ul className="max-h-[48vh] overflow-y-auto divide-y divide-gray-100 border-t border-gray-100">
                        {mode === 'storage' && storageList.map((l) => (
                            <li key={l.id} data-testid="linha-local"><div className="flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50">
                                <input type="checkbox" className="h-4 w-4 accent-primary-600" checked={pickedIds.has(l.id)} onChange={() => toggle(l.id)} aria-label={`Escolher ${l.name}`} />
                                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => toggle(l.id)}>
                                    <span className="block text-sm font-semibold text-gray-800 break-words">{l.name}</span>
                                    <span className="block text-xs text-gray-500">{l.kind} · {(itensPorLocal.get(l.id) || []).length} item(ns){l.note ? ` · ${l.note}` : ''}</span>
                                </button>
                                <Button size="sm" variant="ghost" icon={<IconEdit className="h-4 w-4" />} onClick={() => setEditor({ open: true, local: l })} aria-label={`Editar ${l.name}`}>Editar</Button>
                            </div></li>
                        ))}
                        {mode === 'plate' && categoryList.map((c) => (
                            <li key={c.id}><label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-gray-50">
                                <input type="checkbox" className="h-4 w-4 accent-primary-600" checked={pickedIds.has(c.id)} onChange={() => toggle(c.id)} />
                                <span className="flex-1 text-sm font-medium text-gray-800">{c.name}</span><span className="text-xs text-gray-500">{c.count} itens</span>
                            </label></li>
                        ))}
                        {mode === 'patrimony' && patList.slice(0, 300).map((p) => (
                            <li key={p.id}><label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-gray-50">
                                <input type="checkbox" className="h-4 w-4 accent-primary-600" checked={pickedIds.has(p.id)} onChange={() => toggle(p.id)} />
                                {(() => { const c = categoriaDoBem(p); return <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ color: c.color, background: `${c.color}1f` }} title={c.label}><CategoryIcon cat={c} className="h-4 w-4" /></span>; })()}
                                <span className="w-14 font-mono text-xs font-bold text-gray-700">{p.tagNumber}</span>
                                <span className="flex-1 min-w-0"><span className="block truncate text-sm text-gray-800" title={p.name}>{p.name}</span><span className="block truncate text-xs text-gray-500">{refName(p.sector, 'Sem setor')} · {refName(p.location, 'Sem local')}</span></span>
                                {p.labelPrintedAt
                                    ? <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700" title={`Impressa em ${new Date(p.labelPrintedAt).toLocaleDateString('pt-BR')}`}>impressa</span>
                                    : <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">a imprimir</span>}
                            </label></li>
                        ))}
                        {(mode === 'shelf' || mode === 'product') && productList.slice(0, 300).map((p) => (
                            <li key={p.id}><label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-gray-50">
                                <input type="checkbox" className="h-4 w-4 accent-primary-600" checked={pickedIds.has(p.id)} onChange={() => toggle(p.id)} />
                                <span className="flex-1 min-w-0"><span className="block text-sm text-gray-800 break-words">{p.name}</span><span className="block text-xs text-gray-500">{p.category?.name || 'Sem categoria'}</span></span>
                                <span className={cn('text-xs font-bold whitespace-nowrap', stockEquivalent(p) <= 0 ? 'text-rose-600' : 'text-gray-700')}>{p.quantity} {unitShort(p.unit)}</span>
                            </label></li>
                        ))}
                        {sourceCount > 300 && mode !== 'plate' && <li className="px-4 py-2 text-xs text-gray-500">Mostrando 300 de {sourceCount}. Refine a busca ou use “Todos”.</li>}
                        {!sourceCount && <li><EmptyState title={mode === 'storage' ? 'Nenhum armário ou prateleira ainda' : 'Nada encontrado'} description={mode === 'storage' ? 'Toque em “Novo armário ou prateleira” e já marque os itens que ficam nele.' : undefined} className="py-8" /></li>}
                    </ul>
                </Card>

                {/* 2. Selecionados + opções */}
                <Card className="xl:col-span-3 flex flex-col">
                    <CardHeader title="2. Ajuste" subtitle={`${plural(picked.length, 'item', 'itens')} · ${plural(labels.length, 'etiqueta', 'etiquetas')}`} actions={picked.length ? <Button size="sm" variant="ghost" onClick={() => setPicked([])}>Limpar</Button> : undefined} />
                    <div className="space-y-4 p-4">
                        <Select label="Formato do papel" value={formatId} onChange={(e) => { setFormatId(e.target.value); setStartAt(1); }}>
                            {LABEL_FORMATS.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                        </Select>
                        <p className="-mt-2 text-xs text-gray-500">{format.hint}</p>

                        {mode === 'shelf' && (
                            <div>
                                <p className="field-label">Quantidade na etiqueta</p>
                                <div className="grid grid-cols-3 gap-1 rounded-lg bg-gray-100 p-1 text-xs font-semibold">
                                    {([['stock', 'Estoque atual'], ['custom', 'Definir'], ['blank', 'Sem qtd.']] as [QtyMode, string][]).map(([v, l]) => (
                                        <button key={v} onClick={() => setQtyMode(v)} className={cn('rounded-md px-2 py-1.5', qtyMode === v ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-600')}>{l}</button>
                                    ))}
                                </div>
                                {qtyMode === 'custom' && <p className="mt-1 text-xs text-gray-500">Informe a quantidade de cada item na lista abaixo (ex.: 4 por prateleira).</p>}
                            </div>
                        )}
                        {(mode === 'shelf' || mode === 'plate') && (
                            <Input label="Local (opcional)" placeholder="Ex.: Estante 3 · Prateleira B" value={shelfLocation} onChange={(e) => setShelfLocation(e.target.value)} hint="Vale para todas; pode ser trocado item a item abaixo." />
                        )}
                        {mode === 'product' && (
                            <Select label="Setor de destino (opcional)" value={sectorId} onChange={(e) => setSectorId(e.target.value)}>
                                <option value="">Não exibir</option>{sectors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                            </Select>
                        )}

                        <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm text-gray-700">
                            {mode !== 'plate' && mode !== 'storage' && <label className="flex items-center gap-2"><input type="checkbox" className="accent-primary-600" checked={opts.qr} onChange={(e) => setOpts({ ...opts, qr: e.target.checked })} />QR Code</label>}
                            {mode !== 'plate' && mode !== 'storage' && <label className="flex items-center gap-2"><input type="checkbox" className="accent-primary-600" checked={opts.category} onChange={(e) => setOpts({ ...opts, category: e.target.checked })} />{mode === 'patrimony' ? 'Local (desatualiza ao mover o bem)' : 'Categoria'}</label>}
                            {(mode === 'shelf' || mode === 'product') && <label className="flex items-center gap-2"><input type="checkbox" className="accent-primary-600" checked={opts.ref} onChange={(e) => setOpts({ ...opts, ref: e.target.checked })} />Referência</label>}
                            {mode === 'product' && <label className="flex items-center gap-2"><input type="checkbox" className="accent-primary-600" checked={opts.description} onChange={(e) => setOpts({ ...opts, description: e.target.checked })} />Descrição</label>}
                            {mode === 'storage' && <label className="flex items-center gap-2"><input type="checkbox" className="accent-primary-600" checked={opts.showCount} onChange={(e) => setOpts({ ...opts, showCount: e.target.checked })} />Nº de itens</label>}
                            {mode === 'storage' && <label className="flex items-center gap-2" data-testid="listar-itens"><input type="checkbox" className="accent-primary-600" checked={opts.listItems} onChange={(e) => setOpts({ ...opts, listItems: e.target.checked })} />Listar itens na etiqueta</label>}
                            {mode === 'storage' && <p className="col-span-2 -mt-1 text-xs text-gray-500">A lista e o nº impressos não acompanham mudanças futuras; o QR Code sim. Para etiquetas duradouras, deixe desmarcado.</p>}
                            {mode === 'plate' && <label className="flex items-center gap-2"><input type="checkbox" className="accent-primary-600" checked={opts.logo} onChange={(e) => setOpts({ ...opts, logo: e.target.checked })} />Logo do CAB</label>}
                            {mode === 'plate' && <label className="flex items-center gap-2"><input type="checkbox" className="accent-primary-600" checked={opts.showCount} onChange={(e) => setOpts({ ...opts, showCount: e.target.checked })} />Nº de produtos</label>}
                            <label className="col-span-2 flex items-center gap-2"><input type="checkbox" className="accent-primary-600" checked={opts.outline} onChange={(e) => setOpts({ ...opts, outline: e.target.checked })} />Contorno para recorte (papel comum)</label>
                        </div>

                        {format.cols * format.rows > 1 && (
                            <Input label="Começar na etiqueta nº" type="number" min={1} max={format.cols * format.rows} value={startAt}
                                onChange={(e) => setStartAt(Math.max(1, Math.min(format.cols * format.rows, parseInt(e.target.value, 10) || 1)))} hint="Reaproveita folhas já usadas (pula as posições ocupadas)." />
                        )}
                        <details className="rounded-lg border border-gray-200 p-3 text-sm">
                            <summary className="cursor-pointer font-semibold text-gray-700">Calibrar impressora</summary>
                            <p className="mt-2 text-xs text-gray-500">Se a impressão sair deslocada, ajuste em milímetros (fica salvo para este formato).</p>
                            <div className="mt-2 grid grid-cols-2 gap-2">
                                <Input label="↕ Vertical (mm)" type="number" step="0.5" value={offset.top} onChange={(e) => setOffset('top', parseFloat(e.target.value) || 0)} />
                                <Input label="↔ Horizontal" type="number" step="0.5" value={offset.left} onChange={(e) => setOffset('left', parseFloat(e.target.value) || 0)} />
                            </div>
                        </details>
                    </div>

                    <div className="border-t border-gray-100">
                        {picked.length === 0 ? <EmptyState title="Nenhum item escolhido" description="Marque os itens na lista ao lado." className="py-8" /> : (
                            <ul className="max-h-[40vh] overflow-y-auto divide-y divide-gray-100">
                                {picked.map((it) => {
                                    const p = productById.get(it.id);
                                    return (
                                        <li key={it.id} className="space-y-1.5 px-4 py-2.5">
                                            <div className="flex items-start gap-2">
                                                <span className="flex-1 min-w-0 text-sm font-medium text-gray-800 break-words">{nameOf(it.id)}</span>
                                                <button onClick={() => toggle(it.id)} className="inline-flex h-8 w-8 items-center justify-center rounded text-gray-500 hover:bg-red-50 hover:text-red-600" aria-label={`Remover ${nameOf(it.id)}`}><IconTrash className="h-4 w-4" /></button>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600">
                                                <label className="flex items-center gap-1">Cópias
                                                    <input type="number" min={1} max={500} value={it.copies} aria-label={`Cópias de ${nameOf(it.id)}`} onChange={(e) => update(it.id, { copies: Math.max(1, parseInt(e.target.value, 10) || 1) })} className="field !w-16 !px-2 !py-1 text-center" />
                                                </label>
                                                {mode === 'shelf' && qtyMode === 'custom' && (
                                                    <label className="flex items-center gap-1">Qtd.
                                                        <input aria-label={`Quantidade na etiqueta de ${nameOf(it.id)}`} value={it.qty ?? String(p?.quantity ?? '')} onChange={(e) => update(it.id, { qty: e.target.value.slice(0, 8) })} className="field !w-16 !px-2 !py-1 text-center" />
                                                        <span className="font-semibold">{unitShort(p?.unit)}</span>
                                                    </label>
                                                )}
                                                {(mode === 'shelf' || mode === 'plate') && (
                                                    <input placeholder="Local deste item" value={it.location || ''} onChange={(e) => update(it.id, { location: e.target.value })} className="field !py-1 !px-2 flex-1 min-w-[120px]" />
                                                )}
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>
                </Card>

                {/* 3. Pré-visualização */}
                <Card className="xl:col-span-5 flex flex-col">
                    <CardHeader title="3. Pré-visualização" subtitle={labels.length ? `${plural(labels.length, 'etiqueta', 'etiquetas')} em ${plural(result.pages, 'folha', 'folhas')}${result.pages > 3 ? ' · mostrando as 3 primeiras' : ''}` : 'Tamanho real proporcional'}
                        actions={<Button size="sm" icon={<IconPrint className="h-4 w-4" />} onClick={print} disabled={!labels.length}>Imprimir</Button>} />
                    {awaitingMark.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 border-b border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900" role="status" data-testid="marcar-impressas">
                            <span className="flex-1 min-w-[180px]">A impressão saiu certa? Marque as <b>{awaitingMark.length}</b> etiqueta(s) como impressas para não repeti-las depois.</span>
                            <Button size="sm" variant="success" icon={<IconCheck className="h-4 w-4" />} onClick={marcarImpressas}>Marcar como impressas</Button>
                            <Button size="sm" variant="ghost" onClick={() => setAwaitingMark([])}>Ainda não</Button>
                        </div>
                    )}
                    <div ref={previewRef} className="paper flex-1 min-h-[420px] bg-gray-200">
                        {labels.length ? (
                            <iframe title="Pré-visualização das etiquetas" className="h-[70vh] w-full border-0 bg-[#e5e7eb]"
                                srcDoc={previewDoc.replace('<body>', `<body style="zoom:${zoom.toFixed(3)}">`)} />
                        ) : (
                            <EmptyState title="A pré-visualização aparece aqui" description="Escolha os itens e o formato do papel." icon={<IconTag className="h-7 w-7" />} className="py-24" />
                        )}
                    </div>
                    {mode === 'shelf' && labels.length > 0 && (
                        <p className="border-t border-gray-100 px-4 py-2 text-xs text-gray-500">Dica: para prateleiras use A4 · 14 ou 10 por folha. Em papel comum, marque “Contorno para recorte”.</p>
                    )}
                </Card>
            </div>

            <StorageLocationEditor open={editor.open} local={editor.local} onClose={() => setEditor({ open: false, local: null })}
                onSaved={(id) => setPicked((prev) => (prev.some((p) => p.id === id) ? prev : [...prev, { id, copies: 1 }]))}
                onDeleted={(id) => setPicked((prev) => prev.filter((p) => p.id !== id))} />

            <Modal isOpen={qrModal} onClose={() => setQrModal(false)} size="md" title="Endereço do QR Code"
                subtitle="Endereço que celulares e outros computadores usam para acessar o sistema"
                footer={<div className="flex flex-wrap justify-between gap-2">
                    <Button variant="ghost" onClick={() => { qrBase.setOverride(''); setQrModal(false); toast.success('Voltou para o endereço automático.'); }}>Usar automático</Button>
                    <div className="flex gap-2">
                        <Button variant="secondary" onClick={() => setQrModal(false)}>Cancelar</Button>
                        <Button onClick={() => {
                            if (!/^https?:\/\/[^\s/]+/i.test(qrDraft.trim())) { toast.error('Informe um endereço como http://192.168.1.43:4000'); return; }
                            qrBase.setOverride(qrDraft); setQrModal(false); toast.success('Endereço salvo neste navegador.');
                        }}>Salvar</Button>
                    </div>
                </div>}>
                <div className="space-y-4 text-sm">
                    <Input label="Endereço" value={qrDraft} onChange={(e) => setQrDraft(e.target.value)} placeholder="http://192.168.1.43:4000" className="font-mono" />
                    {qrBase.candidates.length > 0 && (
                        <div>
                            <p className="field-label">Endereços detectados neste servidor</p>
                            <div className="flex flex-wrap gap-2">
                                {qrBase.candidates.map((c) => (
                                    <button key={c.url} onClick={() => setQrDraft(c.url)} className={cn('rounded-lg border px-3 py-1.5 font-mono text-xs', qrDraft === c.url ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-gray-200 hover:border-primary-300')}>
                                        {c.url} <span className="font-sans text-gray-500">({c.interface})</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                    {qrDraft && isLocalUrl(qrDraft) && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">“localhost” só funciona no próprio servidor. Use o IP da máquina na rede.</p>}
                    <div className="rounded-lg bg-gray-50 p-3 text-gray-600">
                        <p><b>Como descobrir o IP do servidor:</b> no Windows, abra o Prompt e digite <code className="rounded bg-gray-200 px-1">ipconfig</code> (linha “Endereço IPv4”); no Linux, <code className="rounded bg-gray-200 px-1">hostname -I</code>. O sistema também mostra o endereço ao iniciar.</p>
                        <p className="mt-2">Para fixar para todos os computadores, defina <code className="rounded bg-gray-200 px-1">PUBLIC_URL=http://IP:4000</code> no arquivo <code className="rounded bg-gray-200 px-1">backend/.env</code>. Recomenda-se IP fixo (reserva no roteador/DHCP).</p>
                        {qrDraft && <p className="mt-2">Teste: abra <a className="font-mono text-primary-700 underline" href={`${qrDraft.replace(/\/+$/, '')}/public/label/${products[0]?.id || ''}`} target="_blank" rel="noreferrer">{qrDraft.replace(/\/+$/, '')}/public/label/…</a> no celular.</p>}
                    </div>
                </div>
            </Modal>
        </div>
    );
};

export default Labels;
