import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { SearchSelect } from '../components/ui/SearchSelect';
import { PageHeader, EmptyState, Segmented, useDebounced } from '../components/ui/Common';
import { IconFile, IconSearch, IconPlus, IconPrint } from '../components/ui/Icons';
import { SignaturePad, SignaturePadHandle } from '../components/SignaturePad';
import { useData } from '../context/DataContext';
import { closeTerm, createTerm, getTerm, listTerms, signTerm, Term } from '../lib/api';
import { dateBR, dateTimeBR, normalize } from '../lib/format';
import { printTerm } from '../lib/printTerm';

const idDe = (v: any) => (v && typeof v === 'object' ? v.id : v) || '';

/** Termo de responsabilidade: quem responde por cada bem, com assinatura na tela. */
const PatrimonyTerms: React.FC = () => {
    const { patrimonies, patrimonyResponsibles, patrimonySectors, patrimonyLocations } = useData();
    const [lista, setLista] = useState<Term[] | null>(null);
    const [erro, setErro] = useState('');
    const [aba, setAba] = useState<'vigentes' | 'pendentes' | 'encerrados'>('vigentes');
    const [busca, setBusca] = useState('');
    const [novo, setNovo] = useState(false);
    const [tipo, setTipo] = useState<'responsavel' | 'sala'>('responsavel');
    const [responsibleId, setResponsibleId] = useState('');
    const [sectorId, setSectorId] = useState('');
    const [locationId, setLocationId] = useState('');
    const [assinante, setAssinante] = useState('');
    const [assinando, setAssinando] = useState<Term | null>(null);
    const [encerrando, setEncerrando] = useState<Term | null>(null);
    const [motivo, setMotivo] = useState('');
    const [salvando, setSalvando] = useState(false);
    const pad = useRef<SignaturePadHandle>(null);
    const q = useDebounced(normalize(busca), 150);

    const carregar = useCallback(async () => { try { setLista(await listTerms()); setErro(''); } catch (e: any) { setErro(e.message); } }, []);
    useEffect(() => { carregar(); }, [carregar]);

    // Prévia: os mesmos bens que o servidor vai colocar no termo
    const bens = useMemo(() => {
        if (tipo === 'responsavel' ? !responsibleId : !sectorId) return [];
        return patrimonies.filter((p) => p.status !== 'Baixado' && (tipo === 'responsavel'
            ? idDe(p.responsible) === responsibleId
            : idDe(p.sector) === sectorId && (!locationId || idDe(p.location) === locationId)));
    }, [patrimonies, tipo, responsibleId, sectorId, locationId]);

    const filtrada = useMemo(() => (lista || []).filter((t) =>
        (aba === 'encerrados' ? !!t.closedAt : !t.closedAt && (aba === 'vigentes' || !t.signedAt)) &&
        (!q || normalize(`${t.number} ${t.holderName} ${t.signerName || ''} ${t.items.map((i) => i.tagNumber).join(' ')}`).includes(q))), [lista, aba, q]);
    const pendentes = (lista || []).filter((t) => !t.closedAt && !t.signedAt).length;

    const abrirNovo = () => { setNovo(true); setResponsibleId(''); setSectorId(''); setLocationId(''); setAssinante(''); };
    const nomeResponsavel = patrimonyResponsibles.find((r) => r.id === responsibleId)?.name || '';

    const gerar = async (comAssinatura: boolean) => {
        const assinatura = comAssinatura && pad.current && !pad.current.isEmpty() ? pad.current.toDataURL() : '';
        if (comAssinatura && !assinatura) { toast.error('Assine no quadro antes de salvar.'); return; }
        const signerName = assinante.trim() || (tipo === 'responsavel' ? nomeResponsavel : '');
        if (comAssinatura && signerName.length < 3) { toast.error('Escreva o nome de quem está assinando.'); return; }
        setSalvando(true);
        try {
            const termo = await createTerm({ type: tipo, responsibleId, sectorId, locationId, signerName, signature: assinatura });
            toast.success(`Termo ${termo.number} ${comAssinatura ? 'assinado e salvo' : 'gerado'}.`);
            setNovo(false);
            await carregar();
            if (!comAssinatura) printTerm(termo);
        } catch (e: any) { toast.error(e.message); } finally { setSalvando(false); }
    };

    const assinar = async () => {
        if (!assinando) return;
        if (!pad.current || pad.current.isEmpty()) { toast.error('Assine no quadro antes de salvar.'); return; }
        setSalvando(true);
        try {
            await signTerm(assinando.id, assinante.trim(), pad.current.toDataURL());
            toast.success('Assinatura registrada.'); setAssinando(null); await carregar();
        } catch (e: any) { toast.error(e.message); } finally { setSalvando(false); }
    };

    const encerrar = async () => {
        if (!encerrando) return;
        setSalvando(true);
        try { await closeTerm(encerrando.id, motivo.trim()); toast.success('Termo encerrado.'); setEncerrando(null); await carregar(); }
        catch (e: any) { toast.error(e.message); } finally { setSalvando(false); }
    };

    const imprimir = async (t: Term) => { try { printTerm(await getTerm(t.id)); } catch (e: any) { toast.error(e.message); } };

    if (erro) return <Card><EmptyState title="Não foi possível abrir" description={erro} action={<Button onClick={carregar}>Tentar de novo</Button>} /></Card>;

    return (
        <div className="space-y-5">
            <PageHeader title="Termos de responsabilidade" subtitle="Quem responde por cada bem, por pessoa ou por sala, com assinatura na tela." icon={<IconFile />}
                actions={<Button icon={<IconPlus className="h-4 w-4" />} onClick={abrirNovo}>Novo termo</Button>} />

            <Card className="p-4">
                <div className="flex flex-col gap-3 sm:flex-row">
                    <Input containerClassName="flex-1" placeholder="Buscar por número, pessoa, sala ou etiqueta..." value={busca} onChange={(e) => setBusca(e.target.value)} icon={<IconSearch />} />
                    <Segmented value={aba} onChange={setAba} options={[{ value: 'vigentes', label: 'Vigentes' }, { value: 'pendentes', label: `Sem assinatura (${pendentes})` }, { value: 'encerrados', label: 'Encerrados' }]} />
                </div>
            </Card>

            {lista === null ? <Card className="p-6 text-sm text-gray-500">Carregando…</Card> : !filtrada.length ? (
                <Card><EmptyState title="Nenhum termo aqui" description="Gere um termo para uma pessoa ou para uma sala." action={<Button onClick={abrirNovo}>Novo termo</Button>} /></Card>
            ) : (
                <div className="space-y-3">
                    {filtrada.map((t) => {
                        const mudou = t.changes && (t.changes.entraram || t.changes.sairam);
                        return (
                            <Card key={t.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                                <div className="min-w-0 space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-bold text-gray-900">{t.holderName}</span>
                                        <Badge variant="secondary">{t.type === 'responsavel' ? 'Pessoa' : 'Sala'}</Badge>
                                        {t.signedAt ? <Badge variant="success">Assinado</Badge> : !t.closedAt && <Badge variant="warning">Sem assinatura</Badge>}
                                        {!!mudou && <Badge variant="danger">Desatualizado: {t.changes!.entraram ? `${t.changes!.entraram} a mais` : ''}{t.changes!.entraram && t.changes!.sairam ? ', ' : ''}{t.changes!.sairam ? `${t.changes!.sairam} a menos` : ''}</Badge>}
                                    </div>
                                    <p className="text-sm text-gray-600">{t.number} · {t.items.length} bem(ns) · {dateBR(t.createdAt)}{t.signedAt ? ` · assinado por ${t.signerName} em ${dateTimeBR(t.signedAt)}` : ''}</p>
                                    {t.closedAt && <p className="text-sm text-gray-500">Encerrado em {dateBR(t.closedAt)}: {t.closedReason}</p>}
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <Button variant="outline" icon={<IconPrint className="h-4 w-4" />} onClick={() => imprimir(t)}>Imprimir</Button>
                                    {!t.closedAt && !t.signedAt && <Button onClick={() => { setAssinando(t); setAssinante(t.type === 'responsavel' ? t.holderName : ''); }}>Assinar</Button>}
                                    {!t.closedAt && <Button variant="ghost" onClick={() => { setEncerrando(t); setMotivo(''); }}>Encerrar</Button>}
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}

            <Modal isOpen={novo} onClose={() => setNovo(false)} title="Novo termo de responsabilidade"
                footer={<div className="flex flex-wrap justify-end gap-2">
                    <Button variant="secondary" onClick={() => setNovo(false)}>Cancelar</Button>
                    <Button variant="outline" disabled={!bens.length || salvando} onClick={() => gerar(false)}>Imprimir para assinar no papel</Button>
                    <Button loading={salvando} disabled={!bens.length} onClick={() => gerar(true)}>Salvar assinado</Button>
                </div>}>
                <div className="space-y-4">
                    <Segmented value={tipo} onChange={setTipo} options={[{ value: 'responsavel', label: 'Por pessoa' }, { value: 'sala', label: 'Por sala' }]} />
                    {tipo === 'responsavel' ? (
                        <SearchSelect label="Responsável" required value={responsibleId} onChange={setResponsibleId}
                            options={patrimonyResponsibles.map((r) => ({ value: r.id, label: r.name }))} placeholder="Selecione a pessoa..." emptyText="Nenhum responsável encontrado." />
                    ) : (
                        <div className="grid gap-3 sm:grid-cols-2">
                            <SearchSelect label="Setor" required value={sectorId} onChange={setSectorId}
                                options={patrimonySectors.map((s) => ({ value: s.id, label: s.name }))} placeholder="Selecione o setor..." emptyText="Nenhum setor encontrado." />
                            <SearchSelect label="Sala / local" value={locationId} onChange={setLocationId} clearLabel="Todo o setor"
                                options={patrimonyLocations.map((l) => ({ value: l.id, label: l.name }))} placeholder="Todo o setor" emptyText="Nenhum local encontrado." />
                        </div>
                    )}
                    {(tipo === 'responsavel' ? responsibleId : sectorId) && (bens.length ? (
                        <>
                            <div className="max-h-56 overflow-auto rounded-lg border border-gray-200">
                                <table className="table-base">
                                    <thead><tr><th>Etiqueta</th><th>Bem</th><th className="!text-right">Qtd.</th></tr></thead>
                                    <tbody>{bens.map((b) => <tr key={b.id}><td>{b.tagNumber}</td><td>{b.name}</td><td className="text-right">{b.quantity || 1}</td></tr>)}</tbody>
                                </table>
                            </div>
                            <Input label="Nome de quem assina" value={assinante} onChange={(e) => setAssinante(e.target.value)} placeholder={tipo === 'responsavel' ? nomeResponsavel : 'Responsável pela sala'} />
                            <SignaturePad ref={pad} label="Assinatura" />
                        </>
                    ) : <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Não há bens ativos para essa escolha. Ajuste o responsável ou o local no cadastro dos bens.</p>)}
                </div>
            </Modal>

            <Modal isOpen={!!assinando} onClose={() => setAssinando(null)} size="md" title={`Assinar ${assinando?.number || ''}`}
                footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setAssinando(null)}>Voltar</Button><Button loading={salvando} onClick={assinar}>Registrar assinatura</Button></div>}>
                {assinando && <div className="space-y-3">
                    <p className="text-sm text-gray-700">{assinando.declaration}</p>
                    <ul className="max-h-40 overflow-auto rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-700">{assinando.items.map((i) => <li key={i.patrimonyId}>{i.tagNumber} — {i.name}</li>)}</ul>
                    <Input label="Nome de quem assina" value={assinante} onChange={(e) => setAssinante(e.target.value)} />
                    <SignaturePad ref={pad} label="Assinatura" />
                </div>}
            </Modal>

            <Modal isOpen={!!encerrando} onClose={() => setEncerrando(null)} size="sm" title="Encerrar termo?"
                footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setEncerrando(null)}>Voltar</Button><Button variant="danger" loading={salvando} disabled={motivo.trim().length < 3} onClick={encerrar}>Encerrar</Button></div>}>
                <p className="mb-3 text-sm text-gray-600">O termo <b>{encerrando?.number}</b> continua guardado, marcado como encerrado.</p>
                <Input label="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: bens devolvidos" />
            </Modal>
        </div>
    );
};

export default PatrimonyTerms;
