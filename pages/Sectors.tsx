import React, { useState, useEffect } from 'react';
import { useData } from '../context/DataContext';
import type { Sector } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';

const SectorForm: React.FC<{ sector?: Sector; onSave: (sector: Omit<Sector, 'id'> | Sector) => Promise<void>; onCancel: () => void; }> = ({ sector, onSave, onCancel }) => {
    const [name, setName] = useState(sector?.name || '');
    const [isSaving, setIsSaving] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            await onSave(sector ? { ...sector, name } : { name });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            <Input label="Nome do Setor" value={name} onChange={e => setName(e.target.value)} required disabled={isSaving} />
            <div className="flex justify-end gap-3 pt-4">
                <Button type="button" variant="secondary" onClick={onCancel} disabled={isSaving}>Cancelar</Button>
                <Button type="submit" disabled={isSaving}>{isSaving ? 'Salvando...' : 'Salvar'}</Button>
            </div>
        </form>
    );
};

const DeleteConfirmationModal: React.FC<{
    sector: Sector | null;
    onClose: () => void;
    onConfirm: (sectorId: string) => Promise<void>;
}> = ({ sector, onClose, onConfirm }) => {
    const [confirmationText, setConfirmationText] = useState('');
    const [isDeleting, setIsDeleting] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (sector) {
            setConfirmationText('');
            setError('');
            setIsDeleting(false);
        }
    }, [sector]);

    if (!sector) return null;

    const handleConfirm = async () => {
        setError('');
        if (confirmationText.toLowerCase() !== sector.name.toLowerCase()) {
            setError('O nome do setor não corresponde.');
            return;
        }
        setIsDeleting(true);
        try {
            await onConfirm(sector.id);
            onClose();
        } catch (err: any) {
            setError(err.message || 'Ocorreu um erro desconhecido.');
        } finally {
            setIsDeleting(false);
        }
    };

    return (
        <Modal isOpen={!!sector} onClose={onClose} title="Confirmar Exclusão">
            <div className="space-y-5">
                <div className="p-4 bg-apple-red/6 rounded-xl">
                    <p className="text-[14px] text-gray-900">
                        Tem certeza que deseja excluir permanentemente o setor <span className="font-semibold">{sector.name}</span>?
                    </p>
                    <p className="text-[13px] text-gray-600 mt-1">
                        Esta ação é <span className="font-semibold text-apple-red">irreversível</span>.
                    </p>
                </div>
                <div className="space-y-2">
                    <p className="text-[13px] text-gray-600">Para confirmar, digite o nome do setor abaixo:</p>
                    <Input value={confirmationText} onChange={(e) => setConfirmationText(e.target.value)} placeholder={sector.name} disabled={isDeleting} />
                </div>
                {error && <p className="text-[13px] text-apple-red font-medium">{error}</p>}
                <div className="flex justify-end gap-3 pt-4 border-t border-apple-separator/50">
                    <Button type="button" variant="secondary" onClick={onClose} disabled={isDeleting}>Cancelar</Button>
                    <Button type="button" variant="danger" onClick={handleConfirm} disabled={isDeleting || confirmationText.toLowerCase() !== sector.name.toLowerCase()}>
                        {isDeleting ? 'Excluindo...' : 'Excluir Setor'}
                    </Button>
                </div>
            </div>
        </Modal>
    );
};

const Sectors: React.FC = () => {
    const { sectors, addSector, updateSector, deleteSector } = useData();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingSector, setEditingSector] = useState<Sector | undefined>(undefined);
    const [deletingSector, setDeletingSector] = useState<Sector | null>(null);

    const handleSave = async (sectorData: Omit<Sector, 'id'> | Sector) => {
        if ('id' in sectorData) {
            await updateSector(sectorData);
        } else {
            await addSector(sectorData);
        }
        setIsModalOpen(false);
        setEditingSector(undefined);
    };

    const handleConfirmDelete = async (sectorId: string) => {
        await deleteSector(sectorId);
    };

    const openAddModal = () => {
        setEditingSector(undefined);
        setIsModalOpen(true);
    };

    const openEditModal = (sector: Sector) => {
        setEditingSector(sector);
        setIsModalOpen(true);
    };

    return (
        <div className="space-y-8 animate-fade-in">
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-[28px] font-semibold text-gray-900 tracking-tight">Setores</h1>
                    <p className="text-[15px] text-gray-600 mt-1">Gerencie os setores da organização.</p>
                </div>
                <Button onClick={openAddModal}>
                    <svg className="h-4 w-4 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                    Novo Setor
                </Button>
            </div>
            
            <Card>
                <div className="divide-y divide-apple-separator/50">
                    {sectors.map(sector => (
                        <div key={sector.id} className="px-6 py-4 flex justify-between items-center hover:bg-apple-hover transition-colors group">
                            <span className="text-[15px] text-gray-900 font-medium">{sector.name}</span>
                            <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                <button className="px-3 py-1.5 rounded-lg text-[13px] font-medium text-apple-blue hover:bg-apple-blue/10 transition-all" onClick={() => openEditModal(sector)}>Editar</button>
                                <button className="px-3 py-1.5 rounded-lg text-[13px] font-medium text-apple-red hover:bg-apple-red/10 transition-all" onClick={() => setDeletingSector(sector)}>Excluir</button>
                            </div>
                        </div>
                    ))}
                </div>
            </Card>

            <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editingSector ? 'Editar Setor' : 'Adicionar Setor'}>
                <SectorForm sector={editingSector} onSave={handleSave} onCancel={() => setIsModalOpen(false)} />
            </Modal>

            <DeleteConfirmationModal
                sector={deletingSector}
                onClose={() => setDeletingSector(null)}
                onConfirm={handleConfirmDelete}
            />
        </div>
    );
};

export default Sectors;