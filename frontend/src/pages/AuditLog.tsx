import React, { useEffect, useState } from 'react';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Badge } from '../components/ui/Badge';
import { PageHeader, EmptyState, Spinner, useDebounced } from '../components/ui/Common';
import { IconSearch, IconFile } from '../components/ui/Icons';
import { Pagination, usePagination } from '../components/ui/Pagination';
import { getAuditLog } from '../lib/api';
import { dateTimeBR } from '../lib/format';

const COR: Record<string, any> = { excluir: 'danger', login_falhou: 'danger', autorizar: 'success', criar: 'info', alterar: 'warning', conciliar: 'indigo' };

/** Trilha de auditoria: quem fez o quê, quando e de onde. */
const AuditLog: React.FC = () => {
    const [busca, setBusca] = useState('');
    const [entidade, setEntidade] = useState('');
    const [linhas, setLinhas] = useState<any[]>([]);
    const [carregando, setCarregando] = useState(true);
    const q = useDebounced(busca, 300);

    useEffect(() => {
        setCarregando(true);
        getAuditLog({ q, entidade, limit: 500 }).then(setLinhas).catch(() => setLinhas([])).finally(() => setCarregando(false));
    }, [q, entidade]);

    const pg = usePagination(linhas, 30, `${q}|${entidade}`);

    return (
        <div className="space-y-5">
            <PageHeader title="Auditoria" icon={<IconFile />} subtitle="Registro de quem cadastrou, alterou ou excluiu — produtos, preços, notas, pedidos, inventário e acessos." />
            <Card className="p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
                <Input containerClassName="md:col-span-2" placeholder="Buscar: nome do produto, número da nota, usuário..." value={busca} onChange={(e) => setBusca(e.target.value)} icon={<IconSearch />} />
                <Select value={entidade} onChange={(e) => setEntidade(e.target.value)} aria-label="Tipo">
                    <option value="">Tudo</option>
                    {['produto', 'nota fiscal', 'pedido', 'inventário', 'usuario', 'usuário', 'fornecedor', 'categoria', 'setor', 'patrimônio'].map((e) => <option key={e} value={e}>{e}</option>)}
                </Select>
            </Card>
            <Card>
                {carregando ? <Spinner label="Carregando..." /> : !linhas.length ? <EmptyState title="Nenhum registro" description="Ajuste a busca." /> : (
                    <>
                        <div className="overflow-x-auto">
                            <table className="table-base">
                                <thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>O que aconteceu</th><th>Alterações</th></tr></thead>
                                <tbody>
                                    {pg.pageItems.map((l) => (
                                        <tr key={l.id}>
                                            <td className="whitespace-nowrap text-sm">{dateTimeBR(l.quando)}<p className="text-[11px] text-gray-600">{l.ip}</p></td>
                                            <td className="text-sm font-medium">{l.usuarioNome || '—'}</td>
                                            <td><Badge variant={COR[l.acao] || 'secondary'}>{l.acao.replace('_', ' ')}</Badge></td>
                                            <td className="text-sm">{l.descricao}</td>
                                            <td className="text-xs text-gray-600">
                                                {l.alteracoes ? Object.entries(l.alteracoes).map(([campo, v]: any) => (
                                                    <p key={campo}><b>{campo}</b>: {String(v.de ?? '—')} → {String(v.para ?? '—')}</p>
                                                )) : '—'}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <div className="border-t border-gray-100 px-4">
                            <Pagination currentPage={pg.page} totalPages={pg.totalPages} onPageChange={pg.setPage} itemsPerPage={pg.perPage} totalItems={pg.total} />
                        </div>
                    </>
                )}
            </Card>
        </div>
    );
};

export default AuditLog;
