
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { Role, Patrimony, PatrimonySector, PatrimonyStatus, PatrimonyLocation, PatrimonyResponsible, PatrimonyMovement } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { Pagination } from '../components/ui/Pagination';
import { printPatrimonySectorFicha } from '../lib/patrimonyFicha';
import toast from 'react-hot-toast';

const MovementModal: React.FC<{
    patrimony: Patrimony;
    sectors: PatrimonySector[];
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (data: any) => Promise<void>;
}> = ({ patrimony, sectors, isOpen, onClose, onSubmit }) => {
    const [destinationSector, setDestinationSector] = useState('');
    const [quantity, setQuantity] = useState(1);
    const [reason, setReason] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (quantity > patrimony.quantity) {
            toast.error('Quantidade superior à disponível.');
            return;
        }
        setIsSaving(true);
        try {
            await onSubmit({
                originSector: typeof patrimony.sector === 'object' && patrimony.sector !== null ? ((patrimony.sector as any).id || (patrimony.sector as any)._id) : patrimony.sector,
                destinationSector,
                quantity,
                reason
            });
            onClose();
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`Movimentar: ${patrimony.name}`}>
            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="bg-gray-50 p-3 rounded-xl border border-slate-100 mb-4">
                    <p className="text-[12px] font-bold text-slate-400 uppercase">Origem Atual</p>
                    <p className="font-bold text-gray-600">
                        {typeof patrimony.sector === 'object' && patrimony.sector !== null ? (patrimony.sector as any).name : sectors.find(s => (s.id === (patrimony.sector as any) || (s as any)._id === (patrimony.sector as any)))?.name || 'Desconhecido'}
                    </p>
                </div>
                <SearchableSelect
                    label="Setor de Destino"
                    value={destinationSector}
                    onChange={setDestinationSector}
                    options={sectors
                        .filter(s => {
                            const currentSectorId = typeof patrimony.sector === 'object' && patrimony.sector !== null ? ((patrimony.sector as any).id || (patrimony.sector as any)._id) : patrimony.sector;
                            return (s.id !== currentSectorId && (s as any)._id !== currentSectorId);
                        })
                        .sort((a, b) => a.name.localeCompare(b.name))
                        .map(s => ({ value: s.id, label: s.name }))}
                    placeholder="Selecione o destino..."
                    emptyText="Nenhum setor encontrado."
                />
                <Input label="Quantidade a Movimentar" type="number" min="1" max={patrimony.quantity} value={quantity} onChange={e => setQuantity(parseInt(e.target.value) || 1)} required />
                <div>
                    <label className="block text-[13px] font-bold text-gray-600 mb-1">Motivo da Movimentação</label>
                    <textarea 
                        value={reason} 
                        onChange={e => setReason(e.target.value)} 
                        className="w-full bg-gray-50 border border-slate-200 rounded-xl p-3 text-gray-900 focus:ring-2 focus:ring-indigo-100 outline-none min-h-[80px]"
                        placeholder="Justifique a movimentação..."
                        required
                    />
                </div>
                <div className="flex justify-end gap-3 pt-4">
                    <Button variant="secondary" onClick={onClose}>Cancelar</Button>
                    <Button type="submit" disabled={isSaving} className="gradient-indigo text-white shadow-lg">
                        Confirmar Solicitação
                    </Button>
                </div>
            </form>
        </Modal>
    );
};

const DischargeModal: React.FC<{
    patrimony: Patrimony;
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (data: any) => Promise<void>;
}> = ({ patrimony, isOpen, onClose, onConfirm }) => {
    const [reason, setReason] = useState(`Declaramos para os devidos fins que o item ${patrimony.name} (TAG: ${patrimony.tagNumber}) está sendo descarregado do patrimônio por motivo de obsolescência/danos irreparáveis.`);
    const [isSaving, setIsSaving] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            await onConfirm({ reason });
            onClose();
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`Dar Baixa no Patrimônio`}>
            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="bg-apple-red/10 p-4 rounded-xl border border-apple-red/10 mb-4">
                    <p className="text-red-700 text-[13px] font-medium">Atenção: Esta ação marcará o item como 'Baixado' e deve ser usada apenas para material descartado ou sem utilidade.</p>
                </div>
                <div>
                    <label className="block text-[13px] font-bold text-gray-600 mb-1">Termo de Descarte / Motivo (Editável)</label>
                    <textarea 
                        value={reason} 
                        onChange={e => setReason(e.target.value)} 
                        className="w-full bg-gray-50 border border-slate-200 rounded-xl p-3 text-gray-900 focus:ring-2 focus:ring-indigo-100 outline-none min-h-[150px]"
                        required
                    />
                </div>
                
                <div className="grid grid-cols-2 gap-6 py-6 border-y border-slate-100">
                    <div className="text-center">
                        <div className="h-16 border-b border-dashed border-slate-300 mb-2"></div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Assinatura Responsável Setor</p>
                    </div>
                    <div className="text-center">
                        <div className="h-16 border-b border-dashed border-slate-300 mb-2"></div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Assinatura Patrimônio</p>
                    </div>
                </div>

                <div className="flex justify-end gap-3 pt-4">
                    <Button variant="secondary" onClick={onClose}>Cancelar</Button>
                    <Button type="submit" disabled={isSaving} className="bg-red-600 hover:bg-red-700 text-white shadow-lg rounded-xl px-4 py-2 text-[13px] font-bold transition-all">
                        Confirmar Baixa Permanente
                    </Button>
                </div>
            </form>
        </Modal>
    );
};

const HistoryModal: React.FC<{
    patrimony: Patrimony;
    movements: PatrimonyMovement[];
    isOpen: boolean;
    onClose: () => void;
}> = ({ patrimony, movements, isOpen, onClose }) => {
    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`Histórico: ${patrimony.name}`}>
            <div className="space-y-4 max-h-[60vh] overflow-y-auto">
                {movements.length > 0 ? (
                    <div className="space-y-3 pr-2">
                        {movements.map((m, idx) => (
                            <div key={m.id || idx} className="bg-gray-50 p-4 rounded-xl border border-slate-100 flex flex-col gap-2">
                                <div className="flex justify-between items-start">
                                    <span className="text-[12px] font-bold text-gray-500">
                                        Data: {new Date(m.createdAt).toLocaleDateString('pt-BR')} 
                                    </span>
                                    <span className="text-[10px] bg-indigo-50 text-indigo-700 px-2 py-1 rounded-xl font-bold uppercase tracking-wider">
                                        {m.status}
                                    </span>
                                </div>
                                <div className="flex justify-between items-center text-[13px] text-gray-600">
                                    <div>
                                        <p><span className="font-bold text-slate-400">De:</span> {typeof m.originSector === 'object' && m.originSector !== null ? (m.originSector as any).name : m.originSector}</p>
                                        <p><span className="font-bold text-slate-400">Para:</span> {typeof m.destinationSector === 'object' && m.destinationSector !== null ? (m.destinationSector as any).name : m.destinationSector}</p>
                                    </div>
                                    <div className="text-right">
                                        <p><span className="font-bold text-slate-400">Qtd:</span> {m.quantity}</p>
                                    </div>
                                </div>
                                {m.reason && (
                                    <p className="text-[12px] text-gray-500 mt-2 italic bg-white p-2 rounded-lg border border-slate-100">
                                        Motivo: {m.reason}
                                    </p>
                                )}
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="text-center py-8 text-slate-400 text-[13px]">
                        Nenhuma movimentação registrada.
                    </div>
                )}
            </div>
            <div className="flex justify-end pt-4 mt-4 border-t border-slate-100">
                <Button variant="secondary" onClick={onClose}>Fechar</Button>
            </div>
        </Modal>
    );
};

const PatrimonyForm: React.FC<{
    patrimony?: Patrimony;
    sectors: PatrimonySector[];
    locations: PatrimonyLocation[];
    responsibles: PatrimonyResponsible[];
    lockedSectorId?: string;
    onSave: (patrimony: any) => Promise<void>;
    onCancel: () => void;
}> = ({ patrimony, sectors, locations, responsibles, lockedSectorId, onSave, onCancel }) => {
    const [name, setName] = useState(patrimony?.name || '');
    const [description, setDescription] = useState(patrimony?.description || '');
    const [tagNumber, setTagNumber] = useState(patrimony?.tagNumber || '');
    const [sectorId, setSectorId] = useState(
        lockedSectorId
            || (typeof patrimony?.sector === 'object' && patrimony.sector !== null ? ((patrimony.sector as any).id || (patrimony.sector as any)._id) : (patrimony?.sector || ''))
    );
    const [locationId, setLocationId] = useState(typeof patrimony?.location === 'object' && patrimony.location !== null ? ((patrimony.location as any).id || (patrimony.location as any)._id) : (patrimony?.location || ''));
    const [responsibleId, setResponsibleId] = useState(typeof patrimony?.responsible === 'object' && patrimony.responsible !== null ? ((patrimony.responsible as any).id || (patrimony.responsible as any)._id) : (patrimony?.responsible || ''));
    const [status, setStatus] = useState<PatrimonyStatus>(patrimony?.status || PatrimonyStatus.Active);
    const [quantity, setQuantity] = useState(patrimony?.quantity || 1);
    const [acquisitionDate, setAcquisitionDate] = useState(
        patrimony?.acquisitionDate 
            ? new Date(patrimony.acquisitionDate).toISOString().split('T')[0] 
            : new Date().toISOString().split('T')[0]
    );
    const [value, setValue] = useState(patrimony?.value || 0);
    const [isSaving, setIsSaving] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!sectorId) {
            toast.error('Por favor, selecione um setor.');
            return;
        }
        setIsSaving(true);
        try {
            const data = {
                name,
                description,
                tagNumber,
                quantity,
                sector: sectorId,
                location: locationId || undefined,
                responsible: responsibleId || undefined,
                status,
                acquisitionDate,
                value
            };
            await onSave(patrimony ? { ...patrimony, ...data } : data);
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-6">
                <div>
                    <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-4 border-b border-slate-100 pb-2">Informações do Bem</h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <Input 
                            label="Nome do Bem" 
                            value={name} 
                            onChange={e => setName(e.target.value)} 
                            required 
                            disabled={isSaving}
                            placeholder="Ex: Projetor Epson X41"
                        />
                        <Input 
                            label="Nº de Tombamento (Tag)" 
                            value={tagNumber} 
                            onChange={e => setTagNumber(e.target.value)} 
                            required 
                            disabled={isSaving}
                            placeholder="Código patrimonial"
                        />
                        <div className="md:col-span-2">
                            <Input 
                                label="Descrição" 
                                value={description} 
                                onChange={e => setDescription(e.target.value)} 
                                required 
                                disabled={isSaving}
                                placeholder="Detalhes técnicos, cor, estado..."
                            />
                        </div>
                    </div>
                </div>

                <div>
                    <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-4 border-b border-slate-100 pb-2">Localização e Aquisição</h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <Input 
                            label="Quantidade" 
                            type="number"
                            min="1"
                            value={quantity} 
                            onChange={e => setQuantity(parseInt(e.target.value) || 1)} 
                            required 
                            disabled={isSaving}
                        />
                        <div>
                            <SearchableSelect
                                label="Setor Responsável"
                                value={sectorId}
                                onChange={setSectorId}
                                options={[...sectors].sort((a, b) => a.name.localeCompare(b.name)).map(s => ({ value: s.id, label: s.name }))}
                                placeholder="Selecione um setor geral"
                                disabled={isSaving || !!lockedSectorId}
                                emptyText="Nenhum setor encontrado."
                            />
                            {lockedSectorId && (
                                <p className="text-[11px] text-gray-500 mt-1">Você só pode cadastrar/editar patrimônios do seu próprio setor.</p>
                            )}
                        </div>
                        <SearchableSelect
                            label="Localização Específica"
                            value={locationId}
                            onChange={setLocationId}
                            options={[
                                { value: '', label: 'Nenhuma (Opcional)' },
                                ...[...locations].sort((a, b) => a.name.localeCompare(b.name)).map(l => ({ value: l.id, label: l.name })),
                            ]}
                            disabled={isSaving}
                            emptyText="Nenhuma localização encontrada."
                        />
                        <SearchableSelect
                            label="Responsável"
                            value={responsibleId}
                            onChange={setResponsibleId}
                            options={[
                                { value: '', label: 'Nenhum (Opcional)' },
                                ...[...responsibles].sort((a, b) => a.name.localeCompare(b.name)).map(r => ({ value: r.id, label: r.name })),
                            ]}
                            disabled={isSaving}
                            emptyText="Nenhum responsável encontrado."
                        />
                        <Select 
                            label="Status" 
                            value={status} 
                            onChange={e => setStatus(e.target.value as PatrimonyStatus)} 
                            required 
                            disabled={isSaving}
                        >
                            <option value={PatrimonyStatus.Active}>Ativo</option>
                            <option value={PatrimonyStatus.Inactive}>Inativo</option>
                            <option value={PatrimonyStatus.Maintenance}>Manutenção</option>
                            <option value={PatrimonyStatus.Discharged}>Baixado</option>
                        </Select>
                        <Input 
                            label="Data de Aquisição" 
                            type="date" 
                            value={acquisitionDate} 
                            onChange={e => setAcquisitionDate(e.target.value)} 
                            required 
                            disabled={isSaving}
                        />
                        <Input 
                            label="Valor Estimado Unitário (R$)" 
                            type="number" 
                            step="0.01" 
                            value={value} 
                            onChange={e => setValue(parseFloat(e.target.value) || 0)} 
                            required 
                            disabled={isSaving}
                        />
                    </div>
                </div>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <Button variant="secondary" onClick={onCancel} disabled={isSaving}>Cancelar</Button>
                <Button type="submit" disabled={isSaving} className="gradient-indigo text-white shadow-lg">
                    {isSaving ? 'Salvando...' : 'Salvar Patrimônio'}
                </Button>
            </div>
        </form>
    );
};

const Patrimonies: React.FC = () => {
    const { user } = useAuth();
    const { 
        patrimonies, patrimonySectors, patrimonyLocations, patrimonyResponsibles, patrimonyMovements, addPatrimony, updatePatrimony, deletePatrimony,
        addPatrimonyMovement, importPatrimoniesCSV 
    } = useData();
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedSector, setSelectedSector] = useState('all');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isMovementModalOpen, setIsMovementModalOpen] = useState(false);
    const [isDischargeModalOpen, setIsDischargeModalOpen] = useState(false);
    const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
    const [editingPatrimony, setEditingPatrimony] = useState<Patrimony | undefined>(undefined);
    const [targetPatrimony, setTargetPatrimony] = useState<Patrimony | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [isImporting, setIsImporting] = useState(false);
    const [importReport, setImportReport] = useState<{ success: number; deleted: number; errors: string[] } | null>(null);

    const isAdmin = user?.role === Role.Admin;
    const myPatrimonySectorId = !isAdmin ? user?.patrimonySector?.id : undefined;

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsImporting(true);
        setImportReport(null);
        toast.loading('Importando CSV...', { id: 'import-toast' });
        try {
            const res = await importPatrimoniesCSV(file);
            const details = res.details || { success: 0, deleted: 0, errors: [] };
            if (details.errors?.length > 0) {
                toast.error(`Importação concluída com ${details.errors.length} linha(s) com erro. Veja os detalhes abaixo.`, { id: 'import-toast' });
            } else {
                toast.success(res.message || 'Processamento concluído com sucesso!', { id: 'import-toast' });
            }
            setImportReport(details);
        } catch (error: any) {
            toast.error(error.message || 'Erro ao processar CSV.', { id: 'import-toast' });
        } finally {
            setIsImporting(false);
            if (fileInputRef.current) {
                fileInputRef.current.value = '';
            }
        }
    };

    const downloadCSVTemplate = () => {
        const headers = ['Ação', 'Nome', 'Descrição', 'Tombamento', 'Quantidade', 'Setor', 'Local', 'Responsável', 'Status', 'Data Aquisição', 'Valor Unitário'];
        const exampleRow = ['INCLUIR', 'Exemplo de Bem', 'Descrição do item aqui', 'TAG12345', '1', 'TI', 'SALA 01', 'JOÃO SILVA', 'Ativo', '2024-01-01', '1500.00'];
        
        // Use semicolon as it's common in Brazil
        const csvContent = [
            headers.join(';'),
            exampleRow.join(';')
        ].join('\n');

        const blob = new Blob(["\ufeff" + csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', 'modelo_importacao_patrimonio.csv');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const printDischargeReceipt = (patrimony: Patrimony) => {
        const printWindow = window.open('', '_blank', 'width=800,height=600');
        if (!printWindow) return;

        const htmlContent = `
            <!DOCTYPE html>
            <html>
            <head>
                <title>Termo de Baixa de Patrimônio</title>
                <style>
                    body { font-family: Arial, sans-serif; padding: 40px; color: #333; line-height: 1.6; }
                    .header { text-align: center; border-bottom: 2px solid #333; padding-bottom: 20px; margin-bottom: 30px; }
                    .title { font-size: 24px; font-weight: bold; text-transform: uppercase; margin: 0; }
                    .subtitle { font-size: 14px; color: #666; margin-top: 5px; }
                    .content { margin-bottom: 40px; }
                    .field { margin-bottom: 15px; }
                    .label { font-weight: bold; font-size: 14px; color: #555; }
                    .value { font-size: 16px; margin-top: 4px; display: block; border-bottom: 1px dotted #ccc; padding-bottom: 4px;}
                    .signatures { display: flex; justify-content: space-around; margin-top: 80px; }
                    .signature-box { text-align: center; width: 40%; }
                    .signature-line { border-top: 1px solid #333; margin-bottom: 10px; }
                    .signature-label { font-size: 14px; font-weight: bold; }
                    @media print {
                        body { -webkit-print-color-adjust: exact; padding: 0; }
                    }
                </style>
            </head>
            <body>
                <div class="header">
                    <h1 class="title">Termo de Baixa de Patrimônio</h1>
                    <p class="subtitle">Documento de comprovação de descarte / expurgo de bem patrimonial</p>
                </div>
                
                <div class="content">
                    <div class="field"><span class="label">Descrição do Bem:</span><span class="value">${patrimony.name} - ${patrimony.description}</span></div>
                    <div class="field"><span class="label">Nº de Tombamento (TAG):</span><span class="value">${patrimony.tagNumber}</span></div>
                    <div class="field"><span class="label">Motivo da Baixa (Termo de Descarte):</span><span class="value">${patrimony.notes || 'Motivo de obsolescência/danos irreparáveis.'}</span></div>
                    <div class="field"><span class="label">Data de Baixa:</span><span class="value">${new Date().toLocaleDateString('pt-BR')}</span></div>
                    <div class="field"><span class="label">Impresso por:</span><span class="value">${user?.name || 'Sistema'}</span></div>
                </div>

                <div class="signatures">
                    <div class="signature-box">
                        <div class="signature-line"></div>
                        <div class="signature-label">Responsável Setorial</div>
                    </div>
                    <div class="signature-box">
                        <div class="signature-line"></div>
                        <div class="signature-label">Setor de Patrimônio</div>
                    </div>
                </div>

                <script>
                    window.onload = () => {
                        window.print();
                        setTimeout(() => window.close(), 500);
                    }
                </script>
            </body>
            </html>
        `;

        printWindow.document.write(htmlContent);
        printWindow.document.close();
    };

    const handlePrintSectorFicha = () => {
        const sectorId = isAdmin ? selectedSector : myPatrimonySectorId;
        const sectorObj = patrimonySectors.find(s => s.id === sectorId);
        if (!sectorObj) {
            toast.error('Selecione um setor específico no filtro acima para gerar a ficha.');
            return;
        }
        const sectorPatrimonies = patrimonies.filter(p => {
            const pSectorId = typeof p.sector === 'object' && p.sector !== null ? (p.sector as any).id : p.sector;
            return pSectorId === sectorObj.id && p.status !== PatrimonyStatus.Discharged;
        });
        const respName = typeof sectorObj.responsibleManager === 'object' && sectorObj.responsibleManager !== null
            ? (sectorObj.responsibleManager as any).name
            : patrimonyResponsibles.find(r => r.id === sectorObj.responsibleManager)?.name || '_________________________________';
        printPatrimonySectorFicha(sectorObj, sectorPatrimonies, respName);
    };

    const filteredPatrimonies = useMemo(() => {
        return patrimonies.filter(p => {
            const pSectorId = typeof p.sector === 'object' && p.sector !== null ? p.sector.id : p.sector;
            const matchesSector = isAdmin
                ? (selectedSector === 'all' || pSectorId === selectedSector)
                : pSectorId === myPatrimonySectorId;
            const lowerSearch = searchTerm.toLowerCase();
            const matchesSearch = p.name.toLowerCase().includes(lowerSearch) ||
                                  p.tagNumber.toLowerCase().includes(lowerSearch) ||
                                  p.description.toLowerCase().includes(lowerSearch);
            return matchesSector && matchesSearch;
        });
    }, [patrimonies, searchTerm, selectedSector, isAdmin, myPatrimonySectorId]);

    const [currentPage, setCurrentPage] = useState(1);
    const PATRIMONIES_PER_PAGE = 12;
    const totalPages = Math.ceil(filteredPatrimonies.length / PATRIMONIES_PER_PAGE);
    const paginatedPatrimonies = filteredPatrimonies.slice((currentPage - 1) * PATRIMONIES_PER_PAGE, currentPage * PATRIMONIES_PER_PAGE);
    if (currentPage > totalPages && totalPages > 0) {
        setCurrentPage(1);
    }

    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, selectedSector]);

    const handleSave = async (data: any) => {
        if (editingPatrimony) {
            await updatePatrimony(data);
            toast.success('Patrimônio atualizado!');
        } else {
            await addPatrimony(data);
            toast.success('Patrimônio cadastrado!');
        }
        setIsModalOpen(false);
        setEditingPatrimony(undefined);
    };

    const handleDelete = async (id: string) => {
        if (window.confirm('Deseja realmente excluir este patrimônio?')) {
            await deletePatrimony(id);
            toast.success('Patrimônio removido!');
        }
    };

    const statusColor = (status: PatrimonyStatus) => {
        switch(status) {
            case PatrimonyStatus.Active: return 'bg-blue-100 text-apple-blue';
            case PatrimonyStatus.Inactive: return 'bg-slate-100 text-gray-600';
            case PatrimonyStatus.Maintenance: return 'bg-amber-100 text-amber-700';
            case PatrimonyStatus.Discharged: return 'bg-apple-red/10 text-red-700';
            default: return 'bg-gray-50 text-gray-900';
        }
    };

    if (!isAdmin && !myPatrimonySectorId) {
        return (
            <div className="space-y-6 animate-fade-in">
                <div>
                    <h1 className="text-3xl font-black text-gray-900 tracking-tight">Patrimônios</h1>
                    <p className="text-gray-500 font-medium">Bens vinculados ao seu setor.</p>
                </div>
                <div className="py-16 text-center bg-white rounded-3xl border-2 border-dashed border-slate-100 text-slate-400 font-bold uppercase tracking-wider text-[13px]">
                    Você ainda não está vinculado a nenhum setor de patrimônio.<br />Contate um administrador para liberar o acesso.
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-fade-in">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-3xl font-black text-gray-900 tracking-tight">{isAdmin ? 'Gestão de Patrimônios' : 'Patrimônios do Meu Setor'}</h1>
                    <p className="text-gray-500 font-medium">Controle e inventário de bens institucionais.</p>
                </div>
                <div className="flex flex-wrap gap-3 mt-4 md:mt-0">
                    {isAdmin && (
                        <>
                            <input type="file" ref={fileInputRef} className="hidden" accept=".csv" onChange={handleFileUpload} />
                            <Button onClick={downloadCSVTemplate} variant="secondary" className="bg-gray-50 text-gray-600 hover:bg-slate-200 shadow-sm rounded-2xl px-4 py-3 flex items-center gap-2 transition-all border-0 font-bold text-[12px]">
                                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                                </svg>
                                Modelo CSV
                            </Button>
                            <Button onClick={() => fileInputRef.current?.click()} disabled={isImporting} variant="secondary" className="bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white shadow-xl rounded-2xl px-6 py-3 flex items-center gap-2 transform hover:scale-105 transition-all outline-none border-0">
                                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                                </svg>
                                {isImporting ? 'Processando...' : 'Importar CSV'}
                            </Button>
                        </>
                    )}
                    <Button onClick={handlePrintSectorFicha} variant="secondary" className="bg-slate-100 text-gray-600 hover:bg-slate-200 shadow-sm rounded-2xl px-4 py-3 flex items-center gap-2 transition-all border-0 font-bold text-[12px]">
                        <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                        </svg>
                        Imprimir Ficha do Setor
                    </Button>
                    <Button onClick={() => { setEditingPatrimony(undefined); setIsModalOpen(true); }} className="gradient-indigo text-white shadow-xl rounded-2xl px-6 py-3 flex items-center gap-2 transform hover:scale-105 transition-all">
                        <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                        </svg>
                        Novo Patrimônio
                    </Button>
                </div>
            </div>

            {importReport && (
                <Card className="p-5 border-0 shadow-lg rounded-3xl">
                    <div className="flex justify-between items-start gap-4">
                        <div>
                            <p className="text-[13px] font-bold text-gray-900">
                                Resultado da importação: {importReport.success} criado(s)/atualizado(s), {importReport.deleted} excluído(s)
                                {importReport.errors.length > 0 ? `, ${importReport.errors.length} com erro` : ''}.
                            </p>
                        </div>
                        <button onClick={() => setImportReport(null)} className="text-slate-400 hover:text-slate-600 text-[13px] font-bold">Fechar</button>
                    </div>
                    {importReport.errors.length > 0 && (
                        <ul className="mt-3 space-y-1 max-h-48 overflow-y-auto text-[12px] text-apple-red bg-apple-red/5 rounded-xl p-3 list-disc list-inside">
                            {importReport.errors.map((err, i) => <li key={i}>{err}</li>)}
                        </ul>
                    )}
                </Card>
            )}

            {/* Resumo Rápido */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card className="p-6 border-0 shadow-lg bg-white rounded-3xl flex items-center gap-4">
                    <div className="p-3 bg-indigo-50 text-indigo-600 rounded-2xl">
                        <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                        </svg>
                    </div>
                    <div>
                        <p className="text-[12px] font-bold text-slate-400 uppercase tracking-wider">Total de Itens</p>
                        <p className="text-2xl font-black text-gray-900">{filteredPatrimonies.reduce((acc, p) => acc + p.quantity, 0)}</p>
                    </div>
                </Card>
                <Card className="p-6 border-0 shadow-lg bg-white rounded-3xl flex items-center gap-4">
                    <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl">
                        <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                    </div>
                    <div>
                        <p className="text-[12px] font-bold text-slate-400 uppercase tracking-wider">Valor do Inventário</p>
                        <p className="text-2xl font-black text-gray-900">
                            {filteredPatrimonies.reduce((acc, p) => acc + (Number(p.value) * p.quantity), 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                        </p>
                    </div>
                </Card>
                <Card className="p-6 border-0 shadow-lg bg-white rounded-3xl flex items-center gap-4">
                    <div className="p-3 bg-amber-50 text-amber-600 rounded-2xl">
                        <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                        </svg>
                    </div>
                    <div className="min-w-0">
                        <p className="text-[12px] font-bold text-slate-400 uppercase tracking-wider">{isAdmin ? 'Setores Ativos' : 'Meu Setor'}</p>
                        <p className="text-2xl font-black text-gray-900 truncate" title={isAdmin ? undefined : (patrimonySectors.find(s => s.id === myPatrimonySectorId)?.name || '-')}>
                            {isAdmin ? patrimonySectors.length : (patrimonySectors.find(s => s.id === myPatrimonySectorId)?.name || '-')}
                        </p>
                    </div>
                </Card>
            </div>

            <Card className="p-4 border-0 shadow-sm bg-white/80 backdrop-blur-md rounded-2xl">
                <div className="flex flex-col md:flex-row gap-4">
                    <div className="flex-grow">
                        <Input
                            placeholder="Buscar por nome, tag ou descrição..."
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                            className="w-full bg-gray-50 border-slate-200"
                        />
                    </div>
                    {isAdmin && (
                        <div className="w-full md:w-64">
                            <SearchableSelect
                                value={selectedSector}
                                onChange={setSelectedSector}
                                options={[
                                    { value: 'all', label: 'Todos os Setores Específicos' },
                                    ...[...patrimonySectors].sort((a, b) => a.name.localeCompare(b.name)).map(s => ({ value: s.id, label: s.name })),
                                ]}
                                className="bg-gray-50"
                                emptyText="Nenhum setor encontrado."
                            />
                        </div>
                    )}
                </div>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredPatrimonies.length > 0 ? (
                    paginatedPatrimonies.map(p => (
                        <Card key={p.id} className="border-0 shadow-sm hover:shadow-xl transition-all duration-300 rounded-2xl overflow-hidden group">
                            <div className="p-5 space-y-4">
                                <div className="flex justify-between items-start">
                                    <div className="flex gap-2">
                                        <span className={`px-2 py-1 rounded-xl text-[10px] font-bold uppercase tracking-wider ${statusColor(p.status)}`}>
                                            {p.status}
                                        </span>
                                        <span className="px-2 py-1 rounded-xl text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700">
                                            {p.quantity} {p.quantity > 1 ? 'UNS' : 'UN'}
                                        </span>
                                    </div>
                                    <span className="text-[12px] font-bold text-slate-400">TAG: {p.tagNumber}</span>
                                </div>
                                <div>
                                    <h3 className="text-[22px] font-semibold text-gray-900 group-hover:text-indigo-700 transition-colors">{p.name}</h3>
                                    <p className="text-[13px] text-gray-500 mt-1 line-clamp-2">{p.description}</p>
                                </div>
                                <div className="pt-3 border-t border-slate-100 flex flex-col gap-2 text-[13px]">
                                    <div className="flex justify-between items-center">
                                        <div className="flex flex-col">
                                            <span className="text-[10px] font-bold text-slate-400 uppercase">Setor Geral</span>
                                            <span className="font-semibold text-gray-600">
                                                {typeof p.sector === 'object' && p.sector !== null ? (p.sector as any).name : patrimonySectors.find(s => s.id === p.sector)?.name || 'N/A'}
                                            </span>
                                        </div>
                                        <div className="flex flex-col text-right">
                                            <span className="text-[10px] font-bold text-slate-400 uppercase">Valor Total</span>
                                            <span className="font-bold text-indigo-700">
                                                {(Number(p.value) * p.quantity).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                            </span>
                                        </div>
                                    </div>
                                    { (p.location || p.responsible) && (
                                        <div className="flex justify-between items-center border-t border-slate-50 pt-2">
                                            <div className="flex flex-col">
                                                <span className="text-[10px] font-bold text-slate-400 uppercase">Local</span>
                                                <span className="font-semibold text-gray-600 text-[11px] max-w-[120px] truncate">
                                                    {typeof p.location === 'object' && p.location !== null ? (p.location as any).name : patrimonyLocations.find(l => l.id === p.location)?.name || '-'}
                                                </span>
                                            </div>
                                            <div className="flex flex-col text-right">
                                                <span className="text-[10px] font-bold text-slate-400 uppercase">Responsável</span>
                                                <span className="font-semibold text-gray-600 text-[11px] max-w-[120px] truncate" title={typeof p.responsible === 'object' && p.responsible !== null ? (p.responsible as any).name : patrimonyResponsibles.find(r => r.id === p.responsible)?.name || '-'}>
                                                    {typeof p.responsible === 'object' && p.responsible !== null ? (p.responsible as any).name : patrimonyResponsibles.find(r => r.id === p.responsible)?.name || '-'}
                                                </span>
                                            </div>
                                        </div>
                                    )}
                                </div>
                                
                                <div className="flex flex-wrap gap-2 pt-2">
                                    <Button 
                                        onClick={() => { setTargetPatrimony(p); setIsHistoryModalOpen(true); }}
                                        variant="secondary"
                                        className="flex-1 text-[10px] py-1 bg-slate-100 text-gray-600 hover:bg-slate-200 border-0"
                                    >
                                        Histórico
                                    </Button>
                                    <Button 
                                        onClick={() => { setTargetPatrimony(p); setIsMovementModalOpen(true); }}
                                        variant="secondary"
                                        className="flex-1 text-[10px] py-1 bg-indigo-50 text-indigo-700 hover:bg-indigo-600 hover:text-white border-0"
                                    >
                                        Movimentação
                                    </Button>
                                    {p.status !== PatrimonyStatus.Discharged && (
                                        <Button 
                                            onClick={() => { setTargetPatrimony(p); setIsDischargeModalOpen(true); }}
                                            variant="secondary"
                                            className="flex-1 text-[10px] py-1 bg-apple-red/10 text-red-700 hover:bg-red-600 hover:text-white border-0"
                                        >
                                            Dar Baixa
                                        </Button>
                                    )}
                                    {p.status === PatrimonyStatus.Discharged && (
                                        <Button 
                                            onClick={() => printDischargeReceipt(p)}
                                            variant="secondary"
                                            className="flex-1 text-[10px] py-1 bg-slate-700 text-white hover:bg-slate-800 border-0"
                                        >
                                            Imprimir Baixa
                                        </Button>
                                    )}
                                </div>
                            </div>
                            <div className="px-5 py-3 bg-gray-50 border-t border-slate-100 flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                <button
                                    onClick={() => { setEditingPatrimony(p); setIsModalOpen(true); }}
                                    className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-white rounded-xl transition-all"
                                >
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                                </button>
                                <button
                                    onClick={() => handleDelete(p.id)}
                                    className="p-2 text-slate-400 hover:text-apple-red hover:bg-white rounded-xl transition-all"
                                >
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                </button>
                            </div>
                        </Card>
                    ))
                ) : (
                    <div className="col-span-full py-12 text-center bg-white rounded-3xl border-2 border-dashed border-slate-100 text-slate-400 font-bold uppercase tracking-wider text-[13px]">
                        Nenhum patrimônio encontrado.
                    </div>
                )}
            </div>

            <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={setCurrentPage}
                itemsPerPage={PATRIMONIES_PER_PAGE}
                totalItems={filteredPatrimonies.length}
            />

            <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editingPatrimony ? 'Editar Patrimônio' : 'Novo Patrimônio'}>
                <PatrimonyForm
                    patrimony={editingPatrimony}
                    sectors={patrimonySectors}
                    locations={patrimonyLocations}
                    responsibles={patrimonyResponsibles}
                    lockedSectorId={!isAdmin ? myPatrimonySectorId : undefined}
                    onSave={handleSave}
                    onCancel={() => setIsModalOpen(false)}
                />
            </Modal>

            {/* Modal de Movimentação */}
            {targetPatrimony && (
                <MovementModal 
                    patrimony={targetPatrimony}
                    sectors={patrimonySectors}
                    isOpen={isMovementModalOpen}
                    onClose={() => setIsMovementModalOpen(false)}
                    onSubmit={async (data) => {
                        await addPatrimonyMovement({ ...data, patrimonyId: (targetPatrimony.id || (targetPatrimony as any)._id), requestedBy: (user?.id || (user as any)?._id) });
                        setIsMovementModalOpen(false);
                    }}
                />
            )}

            {/* Modal de Baixa */}
            {targetPatrimony && (
                <DischargeModal
                    patrimony={targetPatrimony}
                    isOpen={isDischargeModalOpen}
                    onClose={() => setIsDischargeModalOpen(false)}
                    onConfirm={async (data) => {
                        const updatedPatrimony = { ...targetPatrimony, status: PatrimonyStatus.Discharged, notes: data.reason };
                        await updatePatrimony(updatedPatrimony);
                        setIsDischargeModalOpen(false);
                        toast.success('Baixa registrada com sucesso!');
                        
                        // Offer to print receipt
                        if (window.confirm('Baixa registrada com sucesso. Deseja imprimir a ficha de baixa agora?')) {
                            printDischargeReceipt(updatedPatrimony);
                        }
                    }}
                />
            )}

            {/* Modal de Histórico */}
            {targetPatrimony && (
                <HistoryModal
                    patrimony={targetPatrimony}
                    movements={patrimonyMovements.filter(m => {
                        const patrimonyId = typeof m.patrimonyId === 'object' && m.patrimonyId !== null ? (m.patrimonyId as any).id || (m.patrimonyId as any)._id : m.patrimonyId;
                        const targetId = targetPatrimony.id || (targetPatrimony as any)._id;
                        return patrimonyId === targetId;
                    }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())}
                    isOpen={isHistoryModalOpen}
                    onClose={() => setIsHistoryModalOpen(false)}
                />
            )}
        </div>
    );
};

export default Patrimonies;
