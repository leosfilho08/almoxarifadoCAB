import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { PageHeader } from '../../components/ui/Common';
import { IconFile, IconPlus, IconPrint } from '../../components/ui/Icons';
import { useConfirm } from '../../components/ui/ConfirmProvider';
import { SignaturePad, SignaturePadHandle } from '../../components/SignaturePad';
import { saveServiceReport, ServiceReport, ServiceItem, ServicePending } from '../../lib/api';
import { prepararFoto, tratarFalhaFoto } from '../../lib/photo';
import { planSummary, planSvg } from '../../lib/floorPlan';
import { findRoom, roomLabel, SCHOOL_FLOORS, schoolPlans } from '../../lib/schoolPlan';
import { printService } from '../../lib/printService';
import { importClimate, mapMonths, MapData, parseMapBackup } from '../../lib/serviceImport';
import { addDays, MAX_PHOTOS, PRIORITIES, RESULTS, serviceType } from '../../lib/serviceTypes';
import { todayISO } from '../../lib/format';

export type ServiceDraft = Omit<ServiceReport, 'id' | 'number' | 'status' | 'cost'> & { id?: string; number?: string; cost: string };

const dia = (d?: string) => (d ? d.slice(0, 10) : '');

/** Rascunho em branco de um tipo; `anterior` repete prestador e itens do último relatório. */
export const newDraft = (type: string, anterior?: ServiceReport): ServiceDraft => {
    const t = serviceType(type);
    const hoje = todayISO();
    return {
        type, title: type === 'outro' ? anterior?.title || '' : '', serviceDate: hoje, nextDate: addDays(hoje, t.periodicityDays),
        place: anterior?.place || '', follower: anterior?.follower || '',
        company: anterior?.company || '', companyDoc: anterior?.companyDoc || '', technician: anterior?.technician || '', technicianDoc: anterior?.technicianDoc || '', phone: anterior?.phone || '',
        invoice: '', certificate: '', cost: '', summary: '',
        checklist: t.checklist.map((item) => ({ item, result: '', note: '' })),
        items: (anterior?.items || []).map((i) => ({ date: '', identification: i.identification, location: i.location, description: i.description, service: '', result: '', note: '' })),
        pendings: (anterior?.pendings || []).filter((p) => !p.done).map((p) => ({ ...p, deadline: dia(p.deadline) })),
        photos: [], plans: [], signerName: '', technicianSignature: '', schoolSignature: '',
    };
};

export const draftFrom = (r: ServiceReport): ServiceDraft => ({
    ...r, cost: r.cost ? String(r.cost) : '', serviceDate: dia(r.serviceDate), nextDate: dia(r.nextDate),
    items: r.items.map((i) => ({ ...i, date: dia(i.date) })), pendings: r.pendings.map((p) => ({ ...p, deadline: dia(p.deadline) })),
});

const lerDataUrl = (b: Blob) => new Promise<string>((ok, falha) => {
    const fr = new FileReader();
    fr.onload = () => ok(String(fr.result));
    fr.onerror = () => falha(new Error('Não foi possível ler a foto.'));
    fr.readAsDataURL(b);
});

const Secao: React.FC<{ titulo: string; acoes?: React.ReactNode; children: React.ReactNode }> = ({ titulo, acoes, children }) => (
    <Card className="p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-gray-900">{titulo}</h2>
            {acoes}
        </div>
        {children}
    </Card>
);

const Assinatura: React.FC<{ rotulo: string; valor: string; limpar: () => void; refPad: React.Ref<SignaturePadHandle> }> = ({ rotulo, valor, limpar, refPad }) => (valor ? (
    <div>
        <span className="field-label">{rotulo}</span>
        <img src={valor} alt={rotulo} className="h-40 w-full rounded-lg border border-gray-200 bg-white object-contain" />
        <Button variant="ghost" onClick={limpar}>Assinar de novo</Button>
    </div>
) : <SignaturePad ref={refPad} label={rotulo} />);

interface Props { inicial: ServiceDraft; onClose: (mudou: boolean) => void; }

export const ServiceForm: React.FC<Props> = ({ inicial, onClose }) => {
    const confirm = useConfirm();
    const [f, setF] = useState<ServiceDraft>(inicial);
    const [salvando, setSalvando] = useState<'' | 'rascunho' | 'final'>('');
    const [sujo, setSujo] = useState(false);
    const [mapa, setMapa] = useState<MapData | null>(null);
    const [mes, setMes] = useState('');
    const padTec = useRef<SignaturePadHandle>(null);
    const padCol = useRef<SignaturePadHandle>(null);
    const t = serviceType(f.type);

    useEffect(() => { window.scrollTo(0, 0); }, []);
    useEffect(() => {
        if (!sujo) return;
        const avisar = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
        window.addEventListener('beforeunload', avisar);
        return () => window.removeEventListener('beforeunload', avisar);
    }, [sujo]);

    const set = (p: Partial<ServiceDraft>) => { setF((v) => ({ ...v, ...p })); setSujo(true); };
    const campo = (k: keyof ServiceDraft) => ({ value: String(f[k] ?? ''), onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set({ [k]: e.target.value } as Partial<ServiceDraft>) });
    const trocar = <K extends 'checklist' | 'items' | 'pendings' | 'photos'>(k: K, i: number, p: Partial<ServiceDraft[K][number]>) =>
        set({ [k]: f[k].map((x, n) => (n === i ? { ...x, ...p } : x)) } as Partial<ServiceDraft>);
    const remover = (k: 'checklist' | 'items' | 'pendings' | 'photos', i: number) => set({ [k]: f[k].filter((_, n) => n !== i) } as Partial<ServiceDraft>);

    const novoItem = (): ServiceItem => ({ date: '', identification: '', location: '', description: '', service: '', result: '', note: '' });
    const novaPendencia = (): ServicePending => ({ description: '', priority: 'Média', deadline: '' });

    const salas = schoolPlans(f.items);
    /** Clicar na sala põe um item na lista; clicar de novo tira. */
    const alternarSala = async (id: string) => {
        const [floor, room] = id.split(':').map(Number);
        const daSala = (i: ServiceItem) => { const r = findRoom(i.location); return !!r && r.floor === floor && r.room === room; };
        const marcados = f.items.filter(daSala);
        if (!marcados.length) { set({ items: [...f.items, { ...novoItem(), date: f.serviceDate || '', location: roomLabel(floor, room) }] }); return; }
        const preenchido = marcados.some((i) => i.identification || i.description || i.service || i.note || i.result);
        if (preenchido && !(await confirm({ title: 'Tirar a sala?', message: `Os itens de ${roomLabel(floor, room)} serão removidos da lista.`, confirmLabel: 'Remover' }))) return;
        set({ items: f.items.filter((i) => !daSala(i)) });
    };
    const cliqueNaPlanta = (e: React.SyntheticEvent) => {
        const id = (e.target as Element).closest('[data-room]')?.getAttribute('data-room');
        if (id) void alternarSala(id);
    };

    const lerMapa = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const arquivo = e.target.files?.[0];
        e.target.value = '';
        if (!arquivo) return;
        try {
            const d = parseMapBackup(await arquivo.text());
            const meses = mapMonths(d);
            if (!meses.length) { toast.error('Este backup não tem manutenções registradas.'); return; }
            setMapa(d); setMes(meses.includes(dia(f.serviceDate).slice(0, 7)) ? dia(f.serviceDate).slice(0, 7) : meses[0]);
        } catch (err: any) { toast.error(err instanceof SyntaxError ? 'Arquivo inválido: escolha o .json do mapa.' : err.message); }
    };
    const aplicarMapa = async () => {
        if (!mapa) return;
        if (f.items.length && !(await confirm({ title: 'Substituir os itens?', message: 'Os itens, o checklist e as pendências deste relatório serão trocados pelos do mapa.', confirmLabel: 'Substituir', danger: false }))) return;
        const r = importClimate(mapa, mes);
        set({ plans: r.plans, items: r.items, checklist: r.checklist, pendings: r.pendings, summary: r.summary, serviceDate: r.serviceDate, nextDate: addDays(r.serviceDate, t.periodicityDays), technician: r.technician || f.technician, cost: r.cost ? String(r.cost) : f.cost });
        setMapa(null);
        toast.success(`${r.items.length} atendimento(s) importado(s) do mapa.`);
    };

    const adicionarFotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const arquivos = Array.from(e.target.files || []).slice(0, MAX_PHOTOS - f.photos.length);
        e.target.value = '';
        for (const a of arquivos) {
            try {
                const p = await prepararFoto(a);
                const image = await lerDataUrl(p.foto);
                URL.revokeObjectURL(p.previa);
                setF((v) => ({ ...v, photos: [...v.photos, { image, caption: '' }].slice(0, MAX_PHOTOS) })); setSujo(true);
            } catch (err) { toast.error(tratarFalhaFoto('relatorio-servico', err, a)); }
        }
    };

    const assinatura = (ref: React.RefObject<SignaturePadHandle | null>, atual?: string) => atual || (ref.current && !ref.current.isEmpty() ? ref.current.toDataURL() : '');
    const corpo = () => ({ ...f, cost: Number(String(f.cost).replace(',', '.')) || 0, technicianSignature: assinatura(padTec, f.technicianSignature), schoolSignature: assinatura(padCol, f.schoolSignature) });

    const salvar = async (finalizar: boolean) => {
        if (finalizar && !(await confirm({ title: 'Finalizar relatório?', message: 'Depois de finalizado ele não pode mais ser alterado (só cancelado).', confirmLabel: 'Finalizar', danger: false }))) return;
        setSalvando(finalizar ? 'final' : 'rascunho');
        try {
            const salvo = await saveServiceReport(f.id, { ...corpo(), finalize: finalizar });
            setSujo(false);
            if (finalizar) { toast.success(`Relatório ${salvo.number} finalizado.`); onClose(true); return; }
            setF(draftFrom(salvo));
            toast.success(`Rascunho ${salvo.number} salvo.`);
        } catch (e: any) { toast.error(e.message, { duration: 7000 }); } finally { setSalvando(''); }
    };

    const voltar = async () => {
        if (sujo && !(await confirm({ title: 'Sair sem salvar?', message: 'As mudanças deste relatório serão perdidas.', confirmLabel: 'Sair sem salvar' }))) return;
        onClose(!!f.id);
    };

    const semResposta = f.checklist.filter((c) => !c.result).length;
    const imprimir = () => printService({ ...corpo(), id: f.id || '', number: f.number || 'Sem número', status: 'Rascunho' });

    return (
        <div className="space-y-4">
            <PageHeader title={`${f.id ? f.number : 'Novo relatório'} · ${t.label}`} subtitle="Preencha as seções abaixo. O rascunho pode ser salvo a qualquer momento." icon={<IconFile />}
                actions={<><Button variant="secondary" onClick={voltar}>Voltar</Button><Button variant="outline" icon={<IconPrint className="h-4 w-4" />} onClick={imprimir}>Prévia</Button></>} />

            {f.type === 'climatizacao' && (
                <Secao titulo="Importar do mapa de climatização">
                    <p className="mb-3 text-sm text-gray-600">No mapa, use <b>Backup e restauração → Baixar backup</b> e escolha o arquivo aqui. Os aparelhos atendidos no mês entram no relatório.</p>
                    <div className="flex flex-wrap items-end gap-3">
                        <label className="inline-flex cursor-pointer items-center rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
                            Escolher arquivo do mapa
                            <input type="file" accept=".json,application/json" className="sr-only" onChange={lerMapa} data-testid="sv-mapa" />
                        </label>
                        {mapa && <>
                            <Select label="Mês" value={mes} onChange={(e) => setMes(e.target.value)}>
                                {mapMonths(mapa).map((m) => <option key={m} value={m}>{m.split('-').reverse().join('/')}</option>)}
                            </Select>
                            <Button onClick={aplicarMapa}>Importar mês</Button>
                        </>}
                    </div>
                </Secao>
            )}

            <Secao titulo="1. Identificação">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <Input containerClassName="sm:col-span-2" label={f.type === 'outro' ? 'Nome do serviço *' : 'Título (opcional)'} placeholder={f.type === 'outro' ? 'Ex.: Limpeza de fachada' : 'Ex.: Manutenção mensal'} {...campo('title')} />
                    <Input label="Data do serviço *" type="date" value={f.serviceDate || ''} onChange={(e) => set({ serviceDate: e.target.value, nextDate: addDays(e.target.value, t.periodicityDays) })} />
                    <Input label="Próximo previsto" type="date" hint={`Sugestão: a cada ${t.periodicityDays} dias`} {...campo('nextDate')} />
                    <Input containerClassName="sm:col-span-2" label="Local / área atendida" {...campo('place')} />
                    <Input containerClassName="sm:col-span-2" label="Quem acompanhou pelo colégio" {...campo('follower')} />
                </div>
            </Secao>

            <Secao titulo="2. Prestador e documentos">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <Input containerClassName="sm:col-span-2" label="Empresa / prestador *" {...campo('company')} />
                    <Input label="CNPJ / CPF" {...campo('companyDoc')} />
                    <Input label="Telefone" inputMode="tel" {...campo('phone')} />
                    <Input containerClassName="sm:col-span-2" label="Técnico responsável *" {...campo('technician')} />
                    <Input containerClassName="sm:col-span-2" label="Registro profissional (CREA/CFT)" {...campo('technicianDoc')} />
                    <Input label="Nota fiscal / recibo" {...campo('invoice')} />
                    <Input containerClassName="sm:col-span-2" label="Laudo / ART / certificado nº" {...campo('certificate')} />
                    <Input label="Valor (R$)" inputMode="decimal" {...campo('cost')} />
                </div>
            </Secao>

            <Secao titulo="3. Resumo do serviço">
                <Textarea aria-label="Resumo do serviço" rows={4} placeholder="O que foi feito, peças trocadas, produtos usados..." {...campo('summary')} />
            </Secao>

            <Secao titulo={`4. Checklist${semResposta ? ` · ${semResposta} sem resposta` : ''}`}
                acoes={<Button variant="outline" disabled={!semResposta} onClick={() => set({ checklist: f.checklist.map((c) => (c.result ? c : { ...c, result: 'Conforme' })) })}>Marcar os demais como Conforme</Button>}>
                <div className="divide-y divide-gray-200">
                    {f.checklist.map((c, i) => (
                        <div key={i} className="grid gap-2 py-2 lg:grid-cols-[1fr_180px_1fr_auto] lg:items-center">
                            <span className="text-sm text-gray-800">{c.item}</span>
                            <Select aria-label={`Resultado: ${c.item}`} value={c.result} onChange={(e) => trocar('checklist', i, { result: e.target.value })}>
                                <option value="">Responder...</option>
                                {RESULTS.map((r) => <option key={r}>{r}</option>)}
                            </Select>
                            <Input aria-label={`Observação: ${c.item}`} placeholder={c.result === 'Não conforme' ? 'Explique o problema (obrigatório)' : 'Observação'} value={c.note} onChange={(e) => trocar('checklist', i, { note: e.target.value })} />
                            <Button variant="ghost" onClick={() => remover('checklist', i)} aria-label={`Remover ${c.item}`}>×</Button>
                        </div>
                    ))}
                </div>
                <Button variant="outline" icon={<IconPlus className="h-4 w-4" />} onClick={() => { const item = window.prompt('Nova verificação:')?.trim(); if (item) set({ checklist: [...f.checklist, { item, result: '', note: '' }] }); }}>Verificação</Button>
            </Secao>

            <Secao titulo={`5. Itens atendidos (${f.items.length})`} acoes={<Button variant="outline" icon={<IconPlus className="h-4 w-4" />} onClick={() => set({ items: [...f.items, novoItem()] })}>{t.itemLabel}</Button>}>
                {!f.items.length && <p className="text-sm text-gray-500">Adicione cada item atendido, com local e o que foi feito.</p>}
                <div className="space-y-3">
                    {f.items.map((it, i) => (
                        <div key={i} className="grid gap-2 rounded-xl border border-gray-200 p-3 sm:grid-cols-2 lg:grid-cols-4">
                            <Input label={t.itemLabel} placeholder={t.idPlaceholder} value={it.identification} onChange={(e) => trocar('items', i, { identification: e.target.value })} />
                            <Input label="Local" value={it.location} onChange={(e) => trocar('items', i, { location: e.target.value })} />
                            <Input containerClassName="lg:col-span-2" label="Descrição (marca, modelo, capacidade)" value={it.description} onChange={(e) => trocar('items', i, { description: e.target.value })} />
                            <Input containerClassName="sm:col-span-2" label="Serviço executado" value={it.service} onChange={(e) => trocar('items', i, { service: e.target.value })} />
                            <Select label="Condição" value={it.result} onChange={(e) => trocar('items', i, { result: e.target.value })}>
                                <option value="">—</option>
                                {RESULTS.map((r) => <option key={r}>{r}</option>)}
                            </Select>
                            <Input label="Data" type="date" value={it.date || ''} onChange={(e) => trocar('items', i, { date: e.target.value })} />
                            <Input containerClassName="sm:col-span-2 lg:col-span-3" label="Observação" value={it.note} onChange={(e) => trocar('items', i, { note: e.target.value })} />
                            <Button variant="ghost" className="self-end" onClick={() => remover('items', i)}>Remover</Button>
                        </div>
                    ))}
                </div>
            </Secao>

            {f.type === 'climatizacao' && !f.plans?.length && (
                <Secao titulo={`Mapa das salas atendidas (${salas.served})`}>
                    <p className="mb-3 text-sm text-gray-600">Clique nas salas atendidas. Salas escritas no campo <b>Local</b> (ex.: “sala 4”) também ficam marcadas. O mapa sai na impressão.</p>
                    {!!salas.unknown.length && <p className="mb-3 text-sm font-medium text-amber-700">Sem sala no mapa: {salas.unknown.join(', ')}. Clique na sala certa ou escreva o nome completo.</p>}
                    <div className="space-y-4" onClick={cliqueNaPlanta} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cliqueNaPlanta(e); } }}>
                        {salas.plans.map((p, i) => (
                            <figure key={SCHOOL_FLOORS[i].name}>
                                <figcaption className="mb-1 text-sm font-semibold text-gray-800">{p.name}</figcaption>
                                <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white p-2">
                                    <div className="min-w-[640px]" dangerouslySetInnerHTML={{ __html: planSvg(p) }} />
                                </div>
                            </figure>
                        ))}
                    </div>
                </Secao>
            )}

            {!!f.plans?.length && (
                <Secao titulo="Mapa dos aparelhos" acoes={<Button variant="ghost" onClick={() => set({ plans: [] })}>Tirar do relatório</Button>}>
                    <p className="mb-3 text-sm text-gray-600">Verde com ✓: atendido no mês. Vermelho com !: sem atendimento. O mapa sai na impressão.</p>
                    <div className="space-y-4">
                        {f.plans.map((p, i) => (
                            <figure key={i}>
                                <figcaption className="mb-1 text-sm font-semibold text-gray-800">{planSummary(p)}</figcaption>
                                <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white p-2">
                                    <div className="min-w-[640px]" dangerouslySetInnerHTML={{ __html: planSvg(p) }} />
                                </div>
                            </figure>
                        ))}
                    </div>
                </Secao>
            )}

            <Secao titulo={`6. Pendências e recomendações (${f.pendings.length})`} acoes={<Button variant="outline" icon={<IconPlus className="h-4 w-4" />} onClick={() => set({ pendings: [...f.pendings, novaPendencia()] })}>Pendência</Button>}>
                {!f.pendings.length && <p className="text-sm text-gray-500">Nada pendente. As pendências em aberto voltam no próximo relatório.</p>}
                <div className="space-y-2">
                    {f.pendings.map((p, i) => (
                        <div key={i} className="grid gap-2 lg:grid-cols-[1fr_140px_170px_auto_auto] lg:items-center">
                            <Input aria-label="Descrição da pendência" placeholder="O que precisa ser feito" value={p.description} onChange={(e) => trocar('pendings', i, { description: e.target.value })} />
                            <Select aria-label="Prioridade" value={p.priority} onChange={(e) => trocar('pendings', i, { priority: e.target.value })}>{PRIORITIES.map((x) => <option key={x}>{x}</option>)}</Select>
                            <Input aria-label="Prazo" type="date" value={p.deadline || ''} onChange={(e) => trocar('pendings', i, { deadline: e.target.value })} />
                            <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={!!p.done} onChange={(e) => trocar('pendings', i, { done: e.target.checked })} />Resolvida</label>
                            <Button variant="ghost" onClick={() => remover('pendings', i)} aria-label="Remover pendência">×</Button>
                        </div>
                    ))}
                </div>
            </Secao>

            <Secao titulo={`7. Fotos (${f.photos.length} de ${MAX_PHOTOS})`}>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                    {f.photos.map((p, i) => (
                        <div key={i} className="space-y-1">
                            <img src={p.image} alt={p.caption || `Foto ${i + 1}`} className="aspect-square w-full rounded-lg border border-gray-200 bg-white object-contain" />
                            <Input aria-label={`Legenda da foto ${i + 1}`} placeholder="Legenda (antes, depois...)" value={p.caption} onChange={(e) => trocar('photos', i, { caption: e.target.value })} />
                            <Button variant="ghost" onClick={() => remover('photos', i)}>Remover</Button>
                        </div>
                    ))}
                    {f.photos.length < MAX_PHOTOS && (
                        <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-gray-300 text-sm font-medium text-gray-600 hover:bg-gray-50">
                            <IconPlus className="h-5 w-5" />Adicionar foto
                            <input type="file" accept="image/*" multiple className="sr-only" onChange={adicionarFotos} />
                        </label>
                    )}
                </div>
            </Secao>

            <Secao titulo="8. Assinaturas">
                <Input containerClassName="mb-3 max-w-md" label="Quem assina pelo colégio" {...campo('signerName')} />
                <div className="grid gap-4 sm:grid-cols-2">
                    <Assinatura rotulo="Assinatura do técnico" valor={f.technicianSignature || ''} limpar={() => set({ technicianSignature: '' })} refPad={padTec} />
                    <Assinatura rotulo="Assinatura do colégio" valor={f.schoolSignature || ''} limpar={() => set({ schoolSignature: '' })} refPad={padCol} />
                </div>
            </Secao>

            <Card className="sticky bottom-16 lg:bottom-2 z-10 flex flex-wrap justify-end gap-2 p-3">
                <Button variant="outline" loading={salvando === 'rascunho'} disabled={!!salvando} onClick={() => salvar(false)}>Salvar rascunho</Button>
                <Button loading={salvando === 'final'} disabled={!!salvando} onClick={() => salvar(true)}>Finalizar relatório</Button>
            </Card>
        </div>
    );
};
