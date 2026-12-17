import React, { useState, useMemo } from 'react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { Role, PatrimonyMovement, MovementStatus } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import toast from 'react-hot-toast';
import { Pagination, usePagination, usePerPage } from '../components/ui/Pagination';
import { PERMISSIONS, hasPermission } from '../lib/permissions';
import { useConfirm } from '../components/ui/ConfirmProvider';

const PatrimonyMovements: React.FC = () => {
    const confirm = useConfirm();
    const { user } = useAuth();
    const { patrimonyMovements, patrimonySectors, updatePatrimonyMovement, deletePatrimonyMovement } = useData();
    const [filterStatus, setFilterStatus] = useState<MovementStatus | 'all'>('all');

    const filteredMovements = useMemo(() => {
        return patrimonyMovements
            .filter(m => filterStatus === 'all' || m.status === filterStatus)
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }, [patrimonyMovements, filterStatus]);
    const [perPage, setPerPage] = usePerPage('movements', 20);
    const pg = usePagination(filteredMovements, perPage, `${filterStatus}|${perPage}`);

    const handleAction = async (id: string, status: MovementStatus) => {
        try {
            await updatePatrimonyMovement(id, status);
            toast.success(status === MovementStatus.Authorized ? 'Movimentação autorizada!' : 'Movimentação negada!');
        } catch (error: any) {
            toast.error(error?.message || 'Erro ao processar ação.');
        }
    };

    const handleDelete = async (id: string) => {
        if (await confirm('Deseja realmente excluir este registro de movimentação?')) {
            try {
                await deletePatrimonyMovement(id);
                toast.success('Movimentação excluída!');
            } catch (error) {
                toast.error('Erro ao excluir movimentação.');
            }
        }
    };

    const getStatusColor = (status: MovementStatus) => {
        switch (status) {
            case MovementStatus.Requested: return 'warning';
            case MovementStatus.Authorized: return 'success';
            case MovementStatus.Rejected: return 'danger';
            case MovementStatus.Cancelled: return 'secondary';
            default: return 'secondary';
        }
    };

    return (
        <div className="space-y-6 animate-fade-in">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-3xl font-black text-slate-900 tracking-tight">Movimentações de Patrimônio</h1>
                    <p className="text-slate-500 font-medium">Histórico e gestão de transferências entre setores.</p>
                </div>
                <div className="flex gap-2 bg-slate-100 p-1 rounded-xl">
                    {(['all', ...Object.values(MovementStatus)] as const).map(status => (
                        <button
                            key={status}
                            onClick={() => setFilterStatus(status as any)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                                filterStatus === status 
                                    ? 'bg-white text-indigo-600 shadow-sm' 
                                    : 'text-slate-500 hover:text-slate-700'
                            }`}
                        >
                            {status === 'all' ? 'Ver Todos' : status}
                        </button>
                    ))}
                </div>
            </div>

            <div className="grid grid-cols-1 gap-4">
                {filteredMovements.length > 0 ? (
                    pg.pageItems.map(m => (
                        <Card key={m.id} className="border-0 shadow-sm hover:shadow-md transition-all rounded-2xl overflow-hidden p-0">
                            <div className="flex flex-col md:flex-row">
                                <div className="p-5 flex-grow">
                                    <div className="flex justify-between items-start mb-3">
                                        <div className="flex items-center gap-3">
                                            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                                                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                                                </svg>
                                            </div>
                                            <div>
                                                <h3 className="font-bold text-slate-800">
                                                    {(m.patrimonyId && typeof m.patrimonyId === 'object') ? (m.patrimonyId as any).name : 'Patrimônio Removido'}
                                                </h3>
                                                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                                                    Qtd: {m.quantity} | Solicitado em {new Date(m.createdAt).toLocaleDateString('pt-BR')}
                                                </p>
                                            </div>
                                        </div>
                                        <Badge variant={getStatusColor(m.status)}>{m.status}</Badge>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 bg-slate-50 p-3 rounded-xl border border-slate-100">
                                        <div>
                                            <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Origem</p>
                                            <p className="font-semibold text-slate-700">
                                                {typeof m.originSector === 'object' ? (m.originSector as any).name : patrimonySectors.find(s => s.id === (m.originSector as any))?.name || '---'}
                                            </p>
                                            {m.originLocation && typeof m.originLocation === 'object' && <p className="text-xs text-slate-500">{(m.originLocation as any).name}</p>}
                                        </div>
                                        <div>
                                            <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Destino</p>
                                            <p className="font-semibold text-indigo-600">
                                                {typeof m.destinationSector === 'object' ? (m.destinationSector as any).name : patrimonySectors.find(s => s.id === (m.destinationSector as any))?.name || '---'}
                                            </p>
                                            {m.destinationLocation && typeof m.destinationLocation === 'object' && <p className="text-xs text-indigo-500">{(m.destinationLocation as any).name}</p>}
                                        </div>
                                    </div>

                                    <div className="mt-4">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Motivo</p>
                                        <p className="text-sm text-slate-600 italic">"{m.reason || 'Nenhum motivo informado.'}"</p>
                                    </div>
                                </div>

                                {hasPermission(user as any, PERMISSIONS.PATRIMONY_WRITE as any) && (
                                    <div className="bg-slate-50 border-t md:border-t-0 md:border-l border-slate-100 p-4 flex md:flex-col justify-center gap-3 w-full md:w-48">
                                        {m.status === MovementStatus.Requested && (
                                            <>
                                                <Button 
                                                    onClick={() => handleAction(m.id, MovementStatus.Authorized)}
                                                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-lg shadow-emerald-100 py-2.5"
                                                >
                                                    Autorizar
                                                </Button>
                                                <Button 
                                                    onClick={() => handleAction(m.id, MovementStatus.Rejected)}
                                                    variant="secondary"
                                                    className="w-full bg-white text-rose-600 border-rose-100 hover:bg-rose-50 rounded-xl py-2.5"
                                                >
                                                    Negar
                                                </Button>
                                            </>
                                        )}
                                        <Button 
                                            onClick={() => handleDelete(m.id)}
                                            variant="secondary"
                                            className="w-full bg-white text-slate-400 border-slate-200 hover:text-red-600 hover:border-red-100 rounded-xl py-1.5 text-[10px] font-bold uppercase tracking-wider"
                                        >
                                            Excluir Registro
                                        </Button>
                                    </div>
                                )}
                            </div>
                        </Card>
                    ))
                ) : (
                    <Card className="py-20 text-center border-2 border-dashed border-slate-100 bg-white">
                        <p className="text-slate-400 font-bold uppercase tracking-widest">Nenhuma movimentação encontrada</p>
                    </Card>
                )}
            </div>
            <Pagination currentPage={pg.page} totalPages={pg.totalPages} onPageChange={pg.setPage} itemsPerPage={pg.perPage} totalItems={pg.total} onPerPageChange={setPerPage} />
        </div>
    );
};

export default PatrimonyMovements;
