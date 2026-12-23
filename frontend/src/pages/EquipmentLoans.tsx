import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { SearchSelect } from '../components/ui/SearchSelect';
import { PageHeader, EmptyState, Segmented, StatCard, useDebounced } from '../components/ui/Common';
import { IconRefresh, IconSearch, IconPlus, IconX } from '../components/ui/Icons';
import { SignaturePad, SignaturePadHandle } from '../components/SignaturePad';
import { useData } from '../context/DataContext';
import { createLoans, listLoans, Loan, renewLoan, returnLoan } from '../lib/api';
import { dateBR, dateTimeBR, normalize, todayISO } from '../lib/format';

const TZ = { timeZone: 'America/Recife' };
const atrasado = (l: Loan) => l.open && new Date(l.dueAt).getTime() < Date.now();

/** Empréstimo de equipamentos (projetor, notebook, caixa de som) com devolução marcada. */
const EquipmentLoans: React.FC = () => {
    const { patrimonies } = useData();
    const [lista, setLista] = useState<Loan[] | null>(null);
    const [erro, setErro] = useState('');
    const [aba, setAba] = useState<'abertos' | 'devolvidos'>('abertos');
    const [busca, setBusca] = useState('');
    const [novo, setNovo] = useState(false);
    const [escolhidos, setEscolhidos] = useState<string[]>([]);
    const [quem, setQuem] = useState('');
    const [contato, setContato] = useState('');
    const [finalidade, setFinalidade] = useState('');
    const [prazo, setPrazo] = useState(todayISO());
    const [devolvendo, setDevolvendo] = useState<Loan | null>(null);
    const [renovando, setRenovando] = useState<Loan | null>(null);
    const [texto, setTexto] = useState('');
    const [salvando, setSalvando] = useState(false);
    const pad = useRef<SignaturePadHandle>(null);
    const q = useDebounced(normalize(busca), 150);

    const carregar = useCallback(async () => { try { setLista(await listLoans()); setErro(''); } catch (e: any) { setErro(e.message); } }, []);
    useEffect(() => { carregar(); }, [carregar]);

    const fora = useMemo(() => new Set((lista || []).filter((l) => l.open).map((l) => l.patrimonyId)), [lista]);
    const disponiveis = useMemo(() => patrimonies.filter((p) => p.status === 'Ativo' && !fora.has(p.id) && !escolhidos.includes(p.id))
        .map((p) => ({ value: p.id, label: `${p.tagNumber} — ${p.name}` })), [patrimonies, fora, escolhidos]);

    const filtrada = useMemo(() => (lista || []).filter((l) => l.open === (aba === 'abertos') &&
        (!q || normalize(`${l.number} ${l.tagNumber} ${l.name} ${l.borrowerName} ${l.purpose || ''}`).includes(q))), [lista, aba, q]);
    const abertos = (lista || []).filter((l) => l.open);

    const executar = async (acao: () => Promise<unknown>, ok: string, fechar: () => void) => {
        setSalvando(true);
        try { await acao(); toast.success(ok); fechar(); await carregar(); }
        catch (e: any) { toast.error(e.message); } finally { setSalvando(false); }
    };

    const emprestar = () => {
        if (!escolhidos.length) { toast.error('Escolha o equipamento.'); return; }
        if (quem.trim().length < 3) { toast.error('Informe quem está levando.'); return; }
        const signature = pad.current && !pad.current.isEmpty() ? pad.current.toDataURL() : '';
        executar(() => createLoans({ patrimonyIds: escolhidos, borrowerName: quem.trim(), borrowerContact: contato.trim(), purpose: finalidade.trim(), dueAt: prazo, signature }), 'Empréstimo registrado.', () => setNovo(false));
    };

    const abrirNovo = () => { setNovo(true); setEscolhidos([]); setQuem(''); setContato(''); setFinalidade(''); setPrazo(todayISO()); };

    if (erro) return <Card><EmptyState title="Não foi possível abrir" description={erro} action={<Button onClick={carregar}>Tentar de novo</Button>} /></Card>;

    return (
        <div className="space-y-5">
            <PageHeader title="Empréstimos" subtitle="Equipamentos que saíram, com quem estão e quando voltam." icon={<IconRefresh />}
                actions={<Button icon={<IconPlus className="h-4 w-4" />} onClick={abrirNovo}>Novo empréstimo</Button>} />

            <div className="grid grid-cols-2 gap-3">
                <StatCard title="Emprestados" value={abertos.length} description="ainda não voltaram" tone="sky" icon={<IconRefresh />} />
                <StatCard title="Atrasados" value={abertos.filter(atrasado).length} description="passaram do prazo" tone="rose" icon={<IconRefresh />} />
            </div>

            <Card className="p-4">
                <div className="flex flex-col gap-3 sm:flex-row">
                    <Input containerClassName="flex-1" placeholder="Buscar por equipamento, etiqueta ou pessoa..." value={busca} onChange={(e) => setBusca(e.target.value)} icon={<IconSearch />} />
                    <Segmented value={aba} onChange={setAba} options={[{ value: 'abertos', label: 'Em aberto' }, { value: 'devolvidos', label: 'Devolvidos' }]} />
                </div>
            </Card>

            {lista === null ? <Card className="p-6 text-sm text-gray-500">Carregando…</Card> : !filtrada.length ? (
                <Card><EmptyState title={aba === 'abertos' ? 'Nada emprestado agora' : 'Nenhuma devolução registrada'} description="Registre quando um equipamento sair." /></Card>
            ) : (
                <div className="space-y-3">
                    {filtrada.map((l) => (
                        <Card key={l.id} className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between ${atrasado(l) ? 'border-l-4 border-l-rose-500' : ''}`}>
                            <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-bold text-gray-900">{l.tagNumber} — {l.name}</span>
                                    {atrasado(l) && <Badge variant="danger">Atrasado</Badge>}
                                </div>
                                <p className="text-sm text-gray-700">{l.borrowerName}{l.borrowerContact ? ` · ${l.borrowerContact}` : ''}{l.purpose ? ` · ${l.purpose}` : ''}</p>
                                <p className="text-xs text-gray-500">{l.number} · saiu {dateTimeBR(l.lentAt)} · {l.open ? `devolver até ${dateBR(l.dueAt, TZ)}` : `voltou ${dateTimeBR(l.returnedAt!)}${l.returnNotes ? ` — ${l.returnNotes}` : ''}`}</p>
                            </div>
                            {l.open && <div className="flex flex-wrap gap-2">
                                <Button variant="success" onClick={() => { setDevolvendo(l); setTexto(''); }}>Receber de volta</Button>
                                <Button variant="outline" onClick={() => { setRenovando(l); setTexto(todayISO()); }}>Novo prazo</Button>
                            </div>}
                        </Card>
                    ))}
                </div>
            )}

            <Modal isOpen={novo} onClose={() => setNovo(false)} title="Novo empréstimo"
                footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setNovo(false)}>Cancelar</Button><Button loading={salvando} onClick={emprestar}>Emprestar</Button></div>}>
                <div className="space-y-4">
                    <SearchSelect label="Equipamento" required value="" onChange={(v) => v && setEscolhidos((a) => [...a, v])} options={disponiveis}
                        placeholder="Buscar por etiqueta ou nome (pode escolher vários)..." emptyText="Nenhum bem disponível." />
                    {!!escolhidos.length && <ul className="space-y-1">{escolhidos.map((id) => {
                        const p = patrimonies.find((x) => x.id === id);
                        return <li key={id} className="flex items-center justify-between rounded-lg border border-gray-200 px-3 py-1.5 text-sm"><span>{p?.tagNumber} — {p?.name}</span>
                            <button type="button" aria-label="Retirar da lista" className="text-gray-400 hover:text-red-600" onClick={() => setEscolhidos((a) => a.filter((x) => x !== id))}><IconX className="h-4 w-4" /></button></li>;
                    })}</ul>}
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Input label="Quem está levando" required value={quem} onChange={(e) => setQuem(e.target.value)} />
                        <Input label="Telefone ou ramal" value={contato} onChange={(e) => setContato(e.target.value)} />
                        <Input label="Onde / para quê" value={finalidade} onChange={(e) => setFinalidade(e.target.value)} placeholder="Ex.: auditório, culto de sexta" />
                        <Input label="Devolver até" type="date" required min={todayISO()} value={prazo} onChange={(e) => setPrazo(e.target.value)} />
                    </div>
                    <SignaturePad ref={pad} label="Assinatura de quem leva (opcional)" />
                </div>
            </Modal>

            <Modal isOpen={!!devolvendo} onClose={() => setDevolvendo(null)} size="sm" title="Receber de volta"
                footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setDevolvendo(null)}>Voltar</Button>
                    <Button variant="success" loading={salvando} onClick={() => devolvendo && executar(() => returnLoan(devolvendo.id, texto), 'Devolução registrada.', () => setDevolvendo(null))}>Confirmar devolução</Button></div>}>
                <p className="mb-3 text-sm text-gray-600"><b>{devolvendo?.tagNumber} {devolvendo?.name}</b>, com {devolvendo?.borrowerName}.</p>
                <Input label="Observação (estado, acessórios faltando...)" value={texto} onChange={(e) => setTexto(e.target.value)} />
            </Modal>

            <Modal isOpen={!!renovando} onClose={() => setRenovando(null)} size="sm" title="Novo prazo"
                footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setRenovando(null)}>Voltar</Button>
                    <Button loading={salvando} onClick={() => renovando && executar(() => renewLoan(renovando.id, texto), 'Prazo atualizado.', () => setRenovando(null))}>Salvar prazo</Button></div>}>
                <Input label="Devolver até" type="date" min={todayISO()} value={texto} onChange={(e) => setTexto(e.target.value)} />
            </Modal>
        </div>
    );
};

export default EquipmentLoans;
