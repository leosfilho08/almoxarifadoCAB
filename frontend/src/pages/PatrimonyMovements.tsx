import React, { useState, useMemo } from 'react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { MovementStatus } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import toast from 'react-hot-toast';
import { Pagination, usePagination, usePerPage } from '../components/ui/Pagination';
import { PageHeader, EmptyState, Segmented } from '../components/ui/Common';
import { IconRefresh, IconCheck, IconX, IconTrash } from '../components/ui/Icons';
import { useConfirm } from '../components/ui/ConfirmProvider';
import { PERMISSIONS, hasPermission } from '../lib/permissions';
import { dateBR } from '../lib/format';

const statusVariant = (status: MovementStatus) => {
    switch (status) {
        case MovementStatus.Requested: return 'warning';
        case MovementStatus.Authorized: return 'success';
        case MovementStatus.Rejected: return 'danger';
        default: return 'secondary';
    }
};

const PatrimonyMovements: React.FC = () => {
    const confirm = useConfirm();
    const { user } = useAuth();
    const { patrimonyMovements, patrimonySectors, updatePatrimonyMovement, deletePatrimonyMovement } = useData();
    const [filterStatus, setFilterStatus] = useState<MovementStatus | 'all'>('all');
    const podeGerir = hasPermission(user as any, PERMISSIONS.PATRIMONY_WRITE as any);

    const filteredMovements = useMemo(() => patrimonyMovements
        .filter((m) => filterStatus === 'all' || m.status === filterStatus)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()), [patrimonyMovements, filterStatus]);
    const [perPage, setPerPage] = usePerPage('movements', 20);
    const pg = usePagination(filteredMovements, perPage, `${filterStatus}|${perPage}`);

    const sectorName = (s: any) => (s && typeof s === 'object' ? s.name : patrimonySectors.find((x) => x.id === s)?.name) || '—';

    const handleAction = async (id: string, status: MovementStatus) => {
        try {
            await updatePatrimonyMovement(id, status);
            toast.success(status === MovementStatus.Authorized ? 'Movimentação autorizada.' : 'Movimentação negada.');
        } catch { /* erro já exibido */ }
    };

    const handleDelete = async (id: string) => {
        const ok = await confirm({ title: 'Excluir movimentação?', message: 'O registro sai do histórico. O bem continua no setor em que está agora.', danger: true, confirmText: 'Excluir' });
        if (!ok) return;
        try { await deletePatrimonyMovement(id); toast.success('Movimentação excluída.'); } catch { /* erro já exibido */ }
    };

    return (
        <div>
            <PageHeader title="Movimentações de patrimônio" subtitle="Histórico e autorização de transferências de bens entre setores." icon={<IconRefresh />} />

            <Card className="mb-5 p-3 sm:p-4">
                <Segmented value={filterStatus} onChange={setFilterStatus}
                    options={[{ value: 'all' as const, label: 'Todas' }, ...Object.values(MovementStatus).map((s) => ({ value: s, label: s }))]} />
            </Card>

            <div className="space-y-4">
                {filteredMovements.length === 0 ? (
                    <Card><EmptyState title="Nenhuma movimentação encontrada" description="As transferências pedidas na tela Bens patrimoniais aparecem aqui." icon={<IconRefresh className="h-7 w-7" />} /></Card>
                ) : pg.pageItems.map((m) => (
                    <Card key={m.id}>
                        <div className="flex flex-col md:flex-row">
                            <div className="flex-grow p-4 sm:p-5">
                                <div className="mb-3 flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <h3 className="font-bold text-gray-900 break-words">
                                            {m.patrimonyId && typeof m.patrimonyId === 'object' ? (m.patrimonyId as any).name : 'Bem removido'}
                                        </h3>
                                        <p className="text-xs text-gray-600">Quantidade: {m.quantity} · solicitado em {dateBR(m.createdAt)}</p>
                                    </div>
                                    <Badge variant={statusVariant(m.status)}>{m.status}</Badge>
                                </div>

                                <div className="grid grid-cols-1 gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3 sm:grid-cols-2">
                                    <div>
                                        <p className="mb-0.5 text-[11px] font-bold uppercase tracking-wider text-gray-600">Origem</p>
                                        <p className="font-semibold text-gray-800">{sectorName(m.originSector)}</p>
                                        {m.originLocation && typeof m.originLocation === 'object' && <p className="text-xs text-gray-600">{(m.originLocation as any).name}</p>}
                                    </div>
                                    <div>
                                        <p className="mb-0.5 text-[11px] font-bold uppercase tracking-wider text-gray-600">Destino</p>
                                        <p className="font-semibold text-primary-700">{sectorName(m.destinationSector)}</p>
                                        {m.destinationLocation && typeof m.destinationLocation === 'object' && <p className="text-xs text-gray-600">{(m.destinationLocation as any).name}</p>}
                                    </div>
                                </div>

                                <p className="mt-3 text-sm text-gray-700"><span className="font-semibold">Motivo:</span> {m.reason || 'não informado'}</p>
                            </div>

                            {podeGerir && (
                                <div className="flex justify-center gap-2 border-t border-gray-100 bg-gray-50 p-4 md:w-48 md:flex-col md:border-l md:border-t-0">
                                    {m.status === MovementStatus.Requested && (<>
                                        <Button variant="success" className="flex-1 md:flex-none" icon={<IconCheck className="h-4 w-4" />} onClick={() => handleAction(m.id, MovementStatus.Authorized)}>Autorizar</Button>
                                        <Button variant="ghost" className="flex-1 md:flex-none text-red-600 hover:bg-red-50 hover:text-red-700" icon={<IconX className="h-4 w-4" />} onClick={() => handleAction(m.id, MovementStatus.Rejected)}>Negar</Button>
                                    </>)}
                                    <Button variant="ghost" size="sm" className="text-gray-600 hover:text-red-600" icon={<IconTrash className="h-4 w-4" />} onClick={() => handleDelete(m.id)}>Excluir registro</Button>
                                </div>
                            )}
                        </div>
                    </Card>
                ))}
            </div>
            <Pagination currentPage={pg.page} totalPages={pg.totalPages} onPageChange={pg.setPage} itemsPerPage={pg.perPage} totalItems={pg.total} onPerPageChange={setPerPage} />
        </div>
    );
};

export default PatrimonyMovements;
