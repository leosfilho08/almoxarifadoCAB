import React, { useEffect, useState } from 'react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Pagination } from '../components/ui/Pagination';
import { getAuditLogs } from '../lib/api';
import type { AuditLogEntry } from '../types';
import toast from 'react-hot-toast';

const ACTION_LABELS: Record<string, string> = {
    'auth.login_success': 'Login bem-sucedido',
    'auth.login_failure': 'Tentativa de login falhou',
    'order.create': 'Pedido criado',
    'order.authorize': 'Pedido autorizado',
    'order.status_change': 'Status do pedido alterado',
    'order.items_update': 'Itens do pedido editados',
    'admin.export': 'Backup exportado',
    'admin.import': 'Backup restaurado',
};

const formatAction = (action: string) => ACTION_LABELS[action] || action;

const AuditLogPage: React.FC = () => {
    const [logs, setLogs] = useState<AuditLogEntry[]>([]);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(1);
    const [limit] = useState(50);
    const [isLoading, setIsLoading] = useState(true);

    const [filters, setFilters] = useState({ username: '', action: '', startDate: '', endDate: '' });
    const [appliedFilters, setAppliedFilters] = useState(filters);

    useEffect(() => {
        let cancelled = false;
        setIsLoading(true);
        getAuditLogs({ ...appliedFilters, page, limit })
            .then(res => {
                if (cancelled) return;
                setLogs(res.logs);
                setTotal(res.total);
            })
            .catch(() => { if (!cancelled) toast.error('Não foi possível carregar o log de auditoria.'); })
            .finally(() => { if (!cancelled) setIsLoading(false); });
        return () => { cancelled = true; };
    }, [appliedFilters, page, limit]);

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        setPage(1);
        setAppliedFilters(filters);
    };

    const handleClear = () => {
        const empty = { username: '', action: '', startDate: '', endDate: '' };
        setFilters(empty);
        setAppliedFilters(empty);
        setPage(1);
    };

    const totalPages = Math.ceil(total / limit) || 1;

    return (
        <div className="space-y-6 animate-fade-in">
            <div>
                <h1 className="text-[28px] font-semibold text-gray-900 tracking-tight">Log de Auditoria</h1>
                <p className="text-[15px] text-gray-600 mt-1">Registro de quem fez o quê e quando no sistema.</p>
            </div>

            <Card className="p-5">
                <form onSubmit={handleSearch} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                    <Input label="Usuário" placeholder="ex: joao.silva" value={filters.username} onChange={e => setFilters({ ...filters, username: e.target.value })} />
                    <Input label="Ação (contém)" placeholder="ex: order.authorize" value={filters.action} onChange={e => setFilters({ ...filters, action: e.target.value })} />
                    <Input label="De" type="date" value={filters.startDate} onChange={e => setFilters({ ...filters, startDate: e.target.value })} />
                    <Input label="Até" type="date" value={filters.endDate} onChange={e => setFilters({ ...filters, endDate: e.target.value })} />
                    <div className="md:col-span-4 flex justify-end gap-2">
                        <Button type="button" variant="secondary" onClick={handleClear}>Limpar</Button>
                        <Button type="submit">Filtrar</Button>
                    </div>
                </form>
            </Card>

            <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-apple-separator/50">
                        <thead className="bg-apple-bg/50">
                            <tr>
                                <th className="px-4 py-3 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Data/Hora</th>
                                <th className="px-4 py-3 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Usuário</th>
                                <th className="px-4 py-3 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Ação</th>
                                <th className="px-4 py-3 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Entidade</th>
                                <th className="px-4 py-3 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Detalhes</th>
                                <th className="px-4 py-3 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider">IP</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-apple-separator/30">
                            {isLoading ? (
                                <tr><td colSpan={6} className="px-4 py-10 text-center text-[13px] text-gray-500">Carregando...</td></tr>
                            ) : logs.length === 0 ? (
                                <tr><td colSpan={6} className="px-4 py-10 text-center text-[13px] text-gray-500">Nenhum registro encontrado.</td></tr>
                            ) : logs.map(log => (
                                <tr key={log.id} className="hover:bg-apple-hover/50">
                                    <td className="px-4 py-3 text-[12px] text-gray-600 whitespace-nowrap">{new Date(log.createdAt).toLocaleString('pt-BR')}</td>
                                    <td className="px-4 py-3 text-[13px] text-gray-900 font-medium whitespace-nowrap">{log.username || '—'}</td>
                                    <td className="px-4 py-3 text-[13px] text-gray-900 whitespace-nowrap">{formatAction(log.action)}</td>
                                    <td className="px-4 py-3 text-[12px] text-gray-600 whitespace-nowrap">{log.entity || '—'}{log.entityId ? ` #${log.entityId.slice(-6).toUpperCase()}` : ''}</td>
                                    <td className="px-4 py-3 text-[12px] text-gray-500 max-w-[280px] truncate" title={log.details ? JSON.stringify(log.details) : ''}>
                                        {log.details ? JSON.stringify(log.details) : ''}
                                    </td>
                                    <td className="px-4 py-3 text-[12px] text-gray-400 font-mono whitespace-nowrap">{log.ip || '—'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Card>

            <Pagination
                currentPage={page}
                totalPages={totalPages}
                onPageChange={setPage}
                itemsPerPage={limit}
                totalItems={total}
            />
        </div>
    );
};

export default AuditLogPage;
