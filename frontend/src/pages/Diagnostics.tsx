import React, { useState } from 'react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { PageHeader, EmptyState, Spinner, StatCard } from '../components/ui/Common';
import { IconAlert, IconCheck, IconRefresh } from '../components/ui/Icons';
import { getDiagnostics, type Diagnostico, type Severidade } from '../lib/api';
import { conferirTelas, TELAS, type ResultadoTela } from '../lib/screenChecks';
import { viewToPath } from '../lib/router';
import { dateTimeBR } from '../lib/format';

const NIVEL: Record<Severidade, { rotulo: string; cor: any; prazo: string }> = {
    critico: { rotulo: 'Crítico', cor: 'danger', prazo: 'resolver hoje' },
    alto: { rotulo: 'Alto', cor: 'warning', prazo: 'resolver nesta semana' },
    medio: { rotulo: 'Médio', cor: 'info', prazo: 'resolver neste mês' },
    baixo: { rotulo: 'Baixo', cor: 'secondary', prazo: 'quando possível' },
};

/** Diagnóstico geral do sistema (só administrador): confere e mostra o plano de contenção, sem alterar nada. */
const Diagnostics: React.FC = () => {
    const [dados, setDados] = useState<Diagnostico | null>(null);
    const [telas, setTelas] = useState<ResultadoTela[]>([]);
    const [andamento, setAndamento] = useState('');
    const [erro, setErro] = useState('');

    const executar = async () => {
        setErro(''); setDados(null); setTelas([]);
        try {
            setAndamento('Conferindo cadastros e configurações...');
            const d = await getDiagnostics();
            const t = await conferirTelas((n) => setAndamento(`Conferindo telas... ${n} de ${TELAS.length}`));
            setDados(d); setTelas(t);
        } catch (e: any) {
            setErro(e?.message || 'Não foi possível executar o diagnóstico.');
        } finally { setAndamento(''); }
    };

    const telasComFalha = telas.filter((t) => !t.ok);
    const problemas = dados?.problemas || [];
    const conta = (s: Severidade) => problemas.filter((p) => p.severidade === s).length;
    const aprovadas = (dados?.verificacoes.filter((v) => v.ok).length || 0) + telas.length - telasComFalha.length;

    return (
        <div className="space-y-5">
            <PageHeader title="Diagnóstico" icon={<IconAlert />} subtitle="Confere produtos, usuários, patrimônio, telas e configurações. Nada é alterado."
                actions={<div className="flex gap-2 print:hidden">
                    {dados && <Button variant="secondary" onClick={() => window.print()}>Imprimir</Button>}
                    <Button onClick={executar} disabled={!!andamento}><IconRefresh className="h-4 w-4" />{dados ? 'Executar de novo' : 'Executar diagnóstico'}</Button>
                </div>} />

            {andamento && <Spinner label={andamento} className="py-16" />}
            {erro && <Card className="p-4 text-sm text-red-700 dark:text-red-400" role="alert">{erro}</Card>}
            {!dados && !andamento && !erro && <Card><EmptyState title="Nenhum diagnóstico executado" description="Toque em Executar diagnóstico. Leva alguns segundos." /></Card>}

            {dados && (
                <>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        <StatCard title="Críticos" tone="rose" icon={<IconAlert />} value={conta('critico')} description="Resolver hoje" />
                        <StatCard title="Altos" tone="amber" icon={<IconAlert />} value={conta('alto')} description="Nesta semana" />
                        <StatCard title="Médios e baixos" tone="sky" icon={<IconAlert />} value={conta('medio') + conta('baixo')} description="Planejar" />
                        <StatCard title="Aprovadas" tone="emerald" icon={<IconCheck />} value={aprovadas} description={`de ${dados.verificacoes.length + telas.length} verificações`} />
                    </div>
                    <p className="text-xs text-gray-600">Executado em {dateTimeBR(dados.geradoEm)} · banco {dados.banco} · {dados.totais.produtos} produtos, {dados.totais.bens} bens, {dados.totais.usuarios} usuários.</p>

                    <section className="space-y-3">
                        <h2 className="text-base font-semibold">Plano de contenção</h2>
                        {!problemas.length && !telasComFalha.length && <Card><EmptyState title="Nenhum problema encontrado" description="Todas as verificações passaram." /></Card>}
                        {telasComFalha.length > 0 && (
                            <Card className="p-4 space-y-2">
                                <div className="flex flex-wrap items-center gap-2"><Badge variant="danger">Crítico</Badge><h3 className="font-semibold text-sm">Telas com falha ({telasComFalha.length})</h3></div>
                                <ul className="text-xs text-gray-600 list-disc pl-5">{telasComFalha.map((t) => <li key={t.view}><b>{t.nome}</b>: {t.erro}</li>)}</ul>
                                <p className="text-sm"><b>Conter agora:</b> avise os usuários para não usar essas telas.</p>
                                <p className="text-sm"><b>Corrigir:</b> recarregue com Ctrl+F5 e rode de novo. Se persistir, publique novamente e veja os registros do servidor.</p>
                            </Card>
                        )}
                        {problemas.map((p) => (
                            <Card key={p.id} className="p-4 space-y-2 break-inside-avoid">
                                <div className="flex flex-wrap items-center gap-2">
                                    <Badge variant={NIVEL[p.severidade].cor}>{NIVEL[p.severidade].rotulo}</Badge>
                                    <h3 className="font-semibold text-sm">{p.titulo} ({p.quantidade})</h3>
                                </div>
                                <p className="text-xs text-gray-600">{p.area} · {NIVEL[p.severidade].prazo}</p>
                                {p.exemplos.length > 0 && (
                                    <ul className="text-xs text-gray-600 list-disc pl-5">
                                        {p.exemplos.map((x, i) => <li key={i}>{x}</li>)}
                                        {p.quantidade > p.exemplos.length && <li>e mais {p.quantidade - p.exemplos.length}</li>}
                                    </ul>
                                )}
                                <p className="text-sm"><b>Conter agora:</b> {p.conter}</p>
                                <p className="text-sm"><b>Corrigir:</b> {p.corrigir}</p>
                                <a className="inline-block text-sm font-medium text-primary-700 dark:text-primary-400 hover:underline print:hidden" href={viewToPath(p.tela)}>Abrir a tela</a>
                            </Card>
                        ))}
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-base font-semibold">Tudo o que foi verificado</h2>
                        <Card className="p-4 grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3 text-sm">
                            {[...dados.verificacoes.map((v) => ({ chave: v.id, texto: `${v.area}: ${v.nome}`, ok: v.ok })), ...telas.map((t) => ({ chave: `tela-${t.view}`, texto: `Tela: ${t.nome}`, ok: t.ok }))]
                                .map((i) => (
                                    <p key={i.chave} className="flex items-center gap-2">
                                        {i.ok ? <IconCheck className="h-4 w-4 shrink-0 text-emerald-600" /> : <IconAlert className="h-4 w-4 shrink-0 text-amber-600" />}
                                        <span>{i.texto}</span><span className="sr-only">{i.ok ? 'aprovado' : 'com problema'}</span>
                                    </p>
                                ))}
                        </Card>
                        <p className="text-xs text-gray-600">A conferência das telas testa o carregamento e as consultas de cada uma. A aparência não é avaliada.</p>
                    </section>
                </>
            )}
        </div>
    );
};

export default Diagnostics;
