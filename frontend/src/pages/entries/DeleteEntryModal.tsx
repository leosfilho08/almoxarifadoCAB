/** Confirmação de exclusão de nota (estorna o estoque). */

import React, { useState, useEffect } from 'react';
import { ProductEntry } from '../../types';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';


export const DeleteEntryConfirmationModal: React.FC<{
    entry: ProductEntry | null;
    onClose: () => void;
    onConfirm: (entryId: string) => Promise<void>;
}> = ({ entry, onClose, onConfirm }) => {
    const [confirmationText, setConfirmationText] = useState('');
    const [isDeleting, setIsDeleting] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (entry) {
            setConfirmationText('');
            setError('');
            setIsDeleting(false);
        }
    }, [entry]);

    if (!entry) return null;

    const handleConfirm = async () => {
        setError('');
        if (confirmationText.toLowerCase() !== entry.invoiceNumber.toLowerCase()) {
            setError('O número da nota fiscal não corresponde.');
            return;
        }
        setIsDeleting(true);
        try {
            await onConfirm(entry.id);
            onClose();
        } catch (err: any) {
            setError(err.message || 'Ocorreu um erro desconhecido.');
        } finally {
            setIsDeleting(false);
        }
    };

    return (
        <Modal isOpen={!!entry} onClose={onClose} title="Confirmar Exclusão">
            <div className="space-y-4">
                <p className="text-gray-800">Tem certeza que deseja excluir o registro da nota fiscal <strong>#{entry.invoiceNumber}</strong>?</p>
                <p className="text-sm text-yellow-700 bg-yellow-50 p-3 rounded-md">
                    <strong>Atenção:</strong> Esta ação é irreversível e <strong>NÃO</strong> reverterá as alterações de estoque. Se necessário, ajuste o estoque manualmente na tela de produtos.
                </p>
                <div className="p-3 bg-gray-100 border border-gray-200 rounded-md">
                    <p className="text-sm font-medium text-gray-800">Para confirmar, digite o número da nota fiscal abaixo:</p>
                </div>
                <Input value={confirmationText} onChange={(e) => setConfirmationText(e.target.value)} placeholder={entry.invoiceNumber} disabled={isDeleting} />
                {error && <p className="text-sm text-red-600 font-semibold">{error}</p>}
                <div className="flex justify-end space-x-2 pt-4">
                    <Button type="button" variant="secondary" onClick={onClose} disabled={isDeleting} >Cancelar</Button>
                    <Button type="button" variant="danger" onClick={handleConfirm} disabled={isDeleting || confirmationText.toLowerCase() !== entry.invoiceNumber.toLowerCase()}>
                        {isDeleting ? 'Excluindo...' : 'Eu entendo, excluir este registro'}
                    </Button>
                </div>
            </div>
        </Modal>
    );
};

// --- Módulo de Importação Digital: Relatório de Inconsistência ---
