/** Confirmação de exclusão de produto. */

import React, { useState, useEffect } from 'react';
import { Product } from '../../types';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import toast from 'react-hot-toast';

export const DeleteConfirmationModal: React.FC<{
    product: Product | null;
    onClose: () => void;
    onConfirm: (productId: string) => Promise<void>;
}> = ({ product, onClose, onConfirm }) => {
    const [confirmationText, setConfirmationText] = useState('');
    const [isDeleting, setIsDeleting] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (product) {
            setConfirmationText('');
            setError('');
            setIsDeleting(false);
        }
    }, [product]);

    if (!product) return null;

    const handleConfirm = async () => {
        setError('');
        if (confirmationText.toLowerCase() !== product.name.toLowerCase()) {
            setError('O nome do produto não corresponde.');
            return;
        }
        setIsDeleting(true);
        try {
            await onConfirm(product.id);
            toast.success('Produto excluído com sucesso!');
            onClose();
        } catch (err: any) {
            setError(err.message || 'Ocorreu um erro desconhecido.');
        } finally {
            setIsDeleting(false);
        }
    };

    return (
        <Modal isOpen={!!product} onClose={onClose} title="Confirmar Exclusão">
            <div className="space-y-6">
                <div className="bg-red-50/50 p-4 rounded-2xl border border-red-100">
                    <p className="text-slate-800 font-medium">
                        Tem certeza que deseja remover <span className="font-bold text-red-700">{product.name}</span>?
                    </p>
                    <p className="text-sm text-slate-500 mt-2 leading-relaxed">
                        Para preservar a integridade dos relatórios, produtos com histórico serão apenas <span className="font-bold">desativados</span>.
                    </p>
                </div>
                
                <div className="space-y-3">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Confirmação de Segurança</p>
                    <p className="text-sm text-slate-600">Digite o nome do produto para confirmar:</p>
                    <Input
                        value={confirmationText}
                        onChange={(e) => setConfirmationText(e.target.value)}
                        placeholder={product.name}
                        disabled={isDeleting}
                        className="rounded-xl border-slate-200 focus:ring-red-500"
                    />
                </div>

                {error && (
                    <div className="flex items-center gap-2 p-3 bg-red-50 text-red-600 rounded-xl text-sm font-bold animate-shake">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
                        {error}
                    </div>
                )}

                <div className="flex flex-col sm:flex-row justify-end gap-3 pt-4 border-t border-slate-100">
                    <Button 
                        type="button" 
                        variant="secondary" 
                        onClick={onClose} 
                        disabled={isDeleting}
                        
                    >
                        Cancelar
                    </Button>
                    <Button
                        type="button"
                        variant="danger"
                        onClick={handleConfirm}
                        disabled={isDeleting || confirmationText.toLowerCase() !== product.name.toLowerCase()}
                        className={`rounded-xl px-6 font-bold shadow-lg transition-all duration-300 ${isDeleting ? 'bg-slate-400' : 'bg-red-600 hover:bg-red-700 premium-shadow-hover hover:scale-[1.02]'}`}
                    >
                        {isDeleting ? 'Excluindo...' : 'Remover Produto'}
                    </Button>
                </div>
            </div>
        </Modal>
    );
};
