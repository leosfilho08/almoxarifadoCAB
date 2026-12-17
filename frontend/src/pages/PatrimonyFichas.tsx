import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useData } from '../context/DataContext';
import { PatrimonyStatus, Patrimony } from '../types';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { PageHeader, Segmented, EmptyState, useDebounced } from '../components/ui/Common';
import { IconFile, IconPrint, IconSearch, IconUpload, IconMapPin } from '../components/ui/Icons';
import { brl, normalize, refId, refName } from '../lib/format';
import { buildFichaHtml, printFichas, FICHA_PREVIEW_CSS, FichaGroup } from '../lib/ficha';
import { prepararFoto } from '../lib/photo';
import { uploadAssetPhoto } from '../lib/api';
import { AssetDetailModal } from '../components/AssetDetailModal';

type GroupBy = 'location' | 'sector';
const GERENTE_KEY = 'gap-ficha-gerente';
const RESP_KEY = 'gap-ficha-responsaveis';

/** Uma linha da lista de bens do local, com foto e botões para tirar/enviar a foto ali mesmo. */
const LinhaFoto: React.FC<{ bem: Patrimony; onAbrir: () => void; onSalva: () => void }> = ({ bem, onAbrir, onSalva }) => {
    const camera = React.useRef<HTMLInputElement>(null);
    const arquivo = React.useRef<HTMLInputElement>(null);
    const [ocupado, setOcupado] = useState(false);
    const enviar = async (f: File, origem: 'manual' | 'camera') => {
        setOcupado(true);
        try { const p = await prepararFoto(f, 'inteiro'); await uploadAssetPhoto(bem.id, p.foto, p.miniatura, origem); toast.success(`Foto do bem ${bem.tagNumber} salva.`); onSalva(); }
        catch (e: any) { toast.error(e.amigavel ? e.message : (e.message || 'Não foi possível usar esta imagem.')); }
        finally { setOcupado(false); }
    };
    const tem = !!bem.photo?.thumbUrl;
    return (
        <li className="flex items-center gap-3 px-3 py-2" data-testid="linha-foto-bem">
            <button type="button" onClick={onAbrir} title="Abrir a ficha do bem" className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-gray-200 bg-gray-50 text-[10px] text-gray-400">
                {tem ? <img src={bem.photo!.thumbUrl} alt="" className="h-full w-full object-cover" loading="lazy" /> : 'sem foto'}
            </button>
            <div className="min-w-0 flex-1"><p className="font-mono text-xs font-black text-gray-900">#{bem.tagNumber}</p><p className="truncate text-sm text-gray-700">{bem.name}</p></div>
            <div className="flex shrink-0 gap-1.5">
                <Button type="button" size="sm" variant={tem ? 'ghost' : 'outline'} loading={ocupado} onClick={() => camera.current?.click()}>{tem ? 'Trocar' : 'Tirar foto'}</Button>
                {!tem && <Button type="button" size="sm" variant="ghost" disabled={ocupado} onClick={() => arquivo.current?.click()}>Arquivo</Button>}
            </div>
            <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) enviar(f, 'camera'); }} />
            <input ref={arquivo} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) enviar(f, 'manual'); }} />
        </li>
    );
};

const PatrimonyFichas: React.FC = () => {
    const { patrimonies, refresh } = useData();
    const [groupBy, setGroupBy] = useState<GroupBy>('location');
    const [search, setSearch] = useState('');
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [current, setCurrent] = useState<string>('');
    const [includeDischarged, setIncludeDischarged] = useState(false);
    const [showValue, setShowValue] = useState(false);
    const [showFoto, setShowFoto] = useState(true);       // coluna de foto de cada bem na ficha
    const [soSemFoto, setSoSemFoto] = useState(false);
    const [fichaBem, setFichaBem] = useState<Patrimony | null>(null);
    const [gerente, setGerente] = useState(() => localStorage.getItem(GERENTE_KEY) || '');
    const [responsaveis, setResponsaveis] = useState<Record<string, string>>(() => { try { return JSON.parse(localStorage.getItem(RESP_KEY) || '{}'); } catch { return {}; } });
    const [fotos, setFotos] = useState<Record<string, string>>({});
    const q = useDebounced(normalize(search), 150);

    useEffect(() => { localStorage.setItem(GERENTE_KEY, gerente); }, [gerente]);
    useEffect(() => { localStorage.setItem(RESP_KEY, JSON.stringify(responsaveis)); }, [responsaveis]);

    /** Agrupa os bens por local ou setor. */
    const groups = useMemo(() => {
        const map = new Map<string, { key: string; nome: string; setores: Set<string>; locais: Set<string>; itens: Patrimony[]; resp: Map<string, number> }>();
        for (const p of patrimonies) {
            if (!includeDischarged && p.status === PatrimonyStatus.Discharged) continue;
            const id = groupBy === 'location' ? refId(p.location) || 'sem-local' : refId(p.sector) || 'sem-setor';
            const nome = groupBy === 'location' ? refName(p.location, 'Sem local definido') : refName(p.sector, 'Sem setor');
            if (!map.has(id)) map.set(id, { key: id, nome, setores: new Set(), locais: new Set(), itens: [], resp: new Map() });
            const g = map.get(id)!;
            g.itens.push(p);
            g.setores.add(refName(p.sector, ''));
            g.locais.add(refName(p.location, ''));
            const r = refName(p.responsible, '');
            if (r) g.resp.set(r, (g.resp.get(r) || 0) + 1);
        }
        return Array.from(map.values())
            .map((g) => ({
                ...g,
                total: g.itens.reduce((s, p) => s + (Number(p.value) || 0) * (p.quantity || 1), 0),
                respSugerido: [...g.resp.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '',
            }))
            .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));
    }, [patrimonies, groupBy, includeDischarged]);

    const visible = useMemo(() => groups.filter((g) => !q || normalize(g.nome).includes(q)), [groups, q]);

    useEffect(() => { setSelected(new Set()); setCurrent(''); }, [groupBy]);
    useEffect(() => { if (!current && visible.length) setCurrent(visible[0].key); }, [visible, current]);

    const toFicha = (key: string): FichaGroup | null => {
        const g = groups.find((x) => x.key === key);
        if (!g) return null;
        const localizacao = groupBy === 'location'
            ? [g.nome, ...[...g.setores].filter((s) => s && s !== g.nome)].join(' — Setor: ')
            : [...g.locais].filter(Boolean).join(', ') || g.nome;
        return {
            nome: g.nome,
            localizacao,
            responsavel: responsaveis[`${groupBy}:${key}`] ?? g.respSugerido,
            foto: fotos[`${groupBy}:${key}`],
            itens: [...g.itens]
                .sort((a, b) => a.tagNumber.localeCompare(b.tagNumber, 'pt-BR', { numeric: true }))
                .flatMap((p) => Array.from({ length: Math.max(1, p.quantity || 1) }, () => ({
                    etiqueta: p.tagNumber, descricao: p.description || p.name, notaFiscal: p.invoiceNumber || '', classificacao: p.classification || '', valor: Number(p.value) || 0, foto: p.photo?.thumbUrl,
                }))),
        };
    };

    const currentGroup = groups.find((g) => g.key === current);
    const preview = useMemo(() => {
        const f = current ? toFicha(current) : null;
        return f ? buildFichaHtml(f, { gerente, mostrarValor: showValue, mostrarFoto: showFoto }) : '';
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [current, groups, gerente, responsaveis, fotos, showValue, showFoto]);

    const print = (keys: string[]) => {
        const list = keys.map(toFicha).filter(Boolean) as FichaGroup[];
        if (list.length) printFichas(list, { gerente, mostrarValor: showValue, mostrarFoto: showFoto });
    };

    const onFoto = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !current) return;
        const reader = new FileReader();
        reader.onload = () => setFotos({ ...fotos, [`${groupBy}:${current}`]: String(reader.result) });
        reader.readAsDataURL(file);
    };

    const toggle = (key: string) => setSelected((prev) => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });
    const respKey = `${groupBy}:${current}`;

    return (
        <div>
            <PageHeader title="Fichas de setor" icon={<IconFile />}
                subtitle="Ficha de Identificação e Inventário do Setor gerada automaticamente com os bens cadastrados."
                actions={<>
                    <Button variant="outline" icon={<IconPrint className="h-4 w-4" />} disabled={!selected.size} onClick={() => print([...selected])}>Imprimir selecionadas ({selected.size})</Button>
                    <Button icon={<IconPrint className="h-4 w-4" />} disabled={!current} onClick={() => print([current])}>Imprimir esta ficha</Button>
                </>} />

            {patrimonies.length === 0 ? (
                <Card><EmptyState title="Nenhum bem cadastrado" description="Importe a planilha patrimonial em Administração → Backup e configurações, ou restaure seu backup." /></Card>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <Card className="lg:col-span-4 flex flex-col">
                        <div className="space-y-3 border-b border-gray-100 p-4">
                            <Segmented value={groupBy} onChange={setGroupBy} options={[{ value: 'location', label: 'Por local' }, { value: 'sector', label: 'Por setor' }]} />
                            <Input placeholder={groupBy === 'location' ? 'Buscar local (ex.: Sala 12)...' : 'Buscar setor...'} value={search} onChange={(e) => setSearch(e.target.value)} icon={<IconSearch />} />
                            <div className="flex items-center justify-between text-xs">
                                <span className="text-gray-500">{visible.length} {groupBy === 'location' ? 'locais' : 'setores'}</span>
                                <button className="font-semibold text-primary-700 hover:underline" onClick={() => setSelected(selected.size === visible.length ? new Set() : new Set(visible.map((g) => g.key)))}>
                                    {selected.size === visible.length && visible.length ? 'Desmarcar todos' : 'Selecionar todos'}
                                </button>
                            </div>
                        </div>
                        <ul className="max-h-[60vh] overflow-y-auto divide-y divide-gray-100">
                            {visible.map((g) => (
                                <li key={g.key} className={`flex items-center gap-3 px-4 py-2.5 cursor-pointer ${current === g.key ? 'bg-primary-50' : 'hover:bg-gray-50'}`} onClick={() => setCurrent(g.key)}>
                                    <input type="checkbox" className="h-4 w-4 accent-primary-600" checked={selected.has(g.key)} onChange={() => toggle(g.key)} onClick={(e) => e.stopPropagation()} aria-label={`Selecionar ${g.nome}`} />
                                    <div className="min-w-0 flex-1">
                                        <p className={`truncate text-sm ${current === g.key ? 'font-bold text-primary-700' : 'font-medium text-gray-800'}`}>{g.nome}</p>
                                        <p className="text-xs text-gray-500">{g.itens.length} bem(ns) · {brl(g.total)}</p>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </Card>

                    <div className="lg:col-span-8 space-y-4">
                        <Card>
                            <CardHeader title={currentGroup ? currentGroup.nome : 'Selecione um item'} subtitle={currentGroup ? `${currentGroup.itens.length} bem(ns) · ${brl(currentGroup.total)}` : ''} />
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-5">
                                <Input label="Responsável pelo setor" value={responsaveis[respKey] ?? currentGroup?.respSugerido ?? ''} placeholder="Nome do responsável"
                                    onChange={(e) => setResponsaveis({ ...responsaveis, [respKey]: e.target.value })} disabled={!current} />
                                <Input label="Gerente Administrativa Financeira" value={gerente} onChange={(e) => setGerente(e.target.value)} placeholder="Nome (fica salvo para as próximas fichas)" />
                                <div className="flex flex-wrap items-center gap-3 md:col-span-2">
                                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
                                        <IconUpload className="h-4 w-4" /> {fotos[respKey] ? 'Trocar foto do ambiente' : 'Inserir foto do ambiente (só nesta impressão)'}
                                        <input type="file" accept="image/*" className="hidden" onChange={onFoto} disabled={!current} />
                                    </label>
                                    {fotos[respKey] && <button className="text-xs font-semibold text-red-600" onClick={() => { const f = { ...fotos }; delete f[respKey]; setFotos(f); }}>Remover foto</button>}
                                    <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" className="accent-primary-600" checked={includeDischarged} onChange={(e) => setIncludeDischarged(e.target.checked)} /> Incluir bens baixados</label>
                                    <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" className="accent-primary-600" checked={showValue} onChange={(e) => setShowValue(e.target.checked)} /> Mostrar valor por item</label>
                                    <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" className="accent-primary-600" checked={showFoto} onChange={(e) => setShowFoto(e.target.checked)} data-testid="mostrar-foto-bens" /> Foto de cada bem na ficha</label>
                                </div>
                            </div>
                        </Card>

                        {currentGroup && (() => {
                            const comFoto = currentGroup.itens.filter((p) => p.photo?.thumbUrl).length;
                            const lista = [...currentGroup.itens].filter((p) => !soSemFoto || !p.photo?.thumbUrl).sort((a, b) => a.tagNumber.localeCompare(b.tagNumber, 'pt-BR', { numeric: true }));
                            return (
                                <Card data-testid="fotos-dos-bens">
                                    <CardHeader title="Fotos dos bens" subtitle={`${comFoto} de ${currentGroup.itens.length} com foto · aparecem na ficha impressa`} />
                                    <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-5 py-2 text-sm">
                                        <label className="flex items-center gap-2 text-gray-700"><input type="checkbox" className="accent-primary-600" checked={soSemFoto} onChange={(e) => setSoSemFoto(e.target.checked)} /> Mostrar só os que faltam</label>
                                        <span className="hidden text-xs text-gray-500 sm:inline">Toque em “Tirar foto” para abrir a câmera do celular.</span>
                                    </div>
                                    <ul className="max-h-[50vh] divide-y divide-gray-100 overflow-y-auto">
                                        {lista.length === 0 ? <li className="px-5 py-6 text-center text-sm text-gray-500">Todos os bens deste local já têm foto.</li>
                                            : lista.map((p) => <LinhaFoto key={p.id} bem={p} onAbrir={() => setFichaBem(p)} onSalva={() => refresh(['patrimonies'])} />)}
                                    </ul>
                                </Card>
                            );
                        })()}

                        <Card className="p-3 sm:p-5 bg-gray-100">
                            <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-500"><IconMapPin className="h-4 w-4" /> Pré-visualização (papel A4)</p>
                            {preview ? (
                                <div className="paper overflow-auto rounded-lg shadow-inner max-h-[75vh]">
                                    <style>{FICHA_PREVIEW_CSS}</style>
                                    <div className="ficha-preview p-3" dangerouslySetInnerHTML={{ __html: preview }} />
                                </div>
                            ) : <EmptyState title="Selecione um local ou setor" />}
                        </Card>
                    </div>
                </div>
            )}
            <AssetDetailModal bem={fichaBem ? (patrimonies.find((x) => x.id === fichaBem.id) || fichaBem) : null} gestao onClose={() => setFichaBem(null)} onChanged={() => refresh(['patrimonies'])} />
        </div>
    );
};

export default PatrimonyFichas;
