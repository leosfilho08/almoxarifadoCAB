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
            <div className="flex justify-end space-x-2 pt-4">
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
            <div className="space-y-4">
                <p className="text-gray-800">
                    Tem certeza que deseja excluir permanentemente o setor <strong>{sector.name}</strong>?
                </p>
                <p className="text-sm text-gray-600">
                    Esta ação é <strong className="text-red-600">irreversível</strong>.
                </p>
                <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-md">
                    <p className="text-sm font-medium text-yellow-800">
                        Para confirmar, digite o nome do setor abaixo:
                    </p>
                </div>
                <Input
                    value={confirmationText}
                    onChange={(e) => setConfirmationText(e.target.value)}
                    placeholder={sector.name}
                    disabled={isDeleting}
                />
                {error && <p className="text-sm text-red-600 font-semibold">{error}</p>}
                <div className="flex justify-end space-x-2 pt-4">
                    <Button type="button" variant="secondary" onClick={onClose} disabled={isDeleting}>
                        Cancelar
                    </Button>
                    <Button
                        type="button"
                        variant="danger"
                        onClick={handleConfirm}
                        disabled={isDeleting || confirmationText.toLowerCase() !== sector.name.toLowerCase()}
                    >
                        {isDeleting ? 'Excluindo...' : 'Eu entendo, excluir este setor'}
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
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-800">Setores</h1>
                <Button onClick={openAddModal}>Novo Setor</Button>
            </div>
            
            <Card>
                <ul className="divide-y divide-gray-200">
                    {sectors.map(sector => (
                        <li key={sector.id} className="p-4 flex justify-between items-center">
                            <span className="text-gray-800">{sector.name}</span>
                            <div className="space-x-2">
                                <Button variant="secondary" className="px-2 py-1 text-xs" onClick={() => openEditModal(sector)}>Editar</Button>
                                <Button variant="danger" className="px-2 py-1 text-xs" onClick={() => setDeletingSector(sector)}>Excluir</Button>
                            </div>
                        </li>
                    ))}
                </ul>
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