/** Janela de gerenciamento de categorias. */

import React, { useState } from 'react';
import { Category } from '../../types';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import toast from 'react-hot-toast';
import { useConfirm } from '../../components/ui/ConfirmProvider';

export const CategoryManagerModal: React.FC<{
    isOpen: boolean;
    onClose: () => void;
    categories: Category[];
    addCategory: (category: { name: string }) => Promise<void>;
    updateCategory: (category: Category) => Promise<void>;
    deleteCategory: (categoryId: string) => Promise<void>;
}> = ({ isOpen, onClose, categories, addCategory, updateCategory, deleteCategory }) => {
    const [newCategoryName, setNewCategoryName] = useState('');
    const [editingCategory, setEditingCategory] = useState<{ id: string, name: string } | null>(null);
    const confirm = useConfirm();

    const handleAddCategory = async (e: React.FormEvent) => {
        e.preventDefault();
        if (newCategoryName.trim()) {
            await addCategory({ name: newCategoryName.trim() });
            setNewCategoryName('');
        }
    };

    const handleUpdateCategory = async () => {
        if (editingCategory && editingCategory.name.trim()) {
            await updateCategory({ id: editingCategory.id, name: editingCategory.name.trim() });
            setEditingCategory(null);
        }
    };
    
    const handleDeleteCategory = async (categoryId: string) => {
        if (await confirm('Tem certeza que deseja excluir esta categoria? Esta ação não pode ser desfeita.')) {
            await deleteCategory(categoryId);
            toast.success('Categoria excluída!');
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Gerir Categorias">
            <div className="space-y-6">
                <form onSubmit={handleAddCategory} className="flex gap-3">
                    <Input
                        placeholder="Nome da nova categoria..."
                        value={newCategoryName}
                        onChange={e => setNewCategoryName(e.target.value)}
                        className="flex-grow rounded-xl border-slate-200 focus:ring-primary-500"
                    />
                    <Button type="submit" className="gradient-blue text-white font-bold rounded-xl px-6 premium-shadow-hover">
                        Adicionar
                    </Button>
                </form>
                
                <div className="space-y-3">
                     <div className="flex items-center gap-2 mb-2">
                        <div className="h-5 w-1 bg-slate-300 rounded-full"></div>
                        <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest">Categorias Existentes</h3>
                    </div>
                    <div className="max-h-72 overflow-y-auto pr-2 custom-scrollbar">
                        <ul className="space-y-2">
                            {categories.map(cat => (
                                <li key={cat.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50/50 border border-slate-100/50 hover:bg-white hover:border-blue-100 hover:shadow-sm transition-all group">
                                    {editingCategory?.id === cat.id ? (
                                        <div className="flex-grow flex gap-2">
                                            <Input
                                                value={editingCategory.name}
                                                onChange={e => setEditingCategory({ ...editingCategory, name: e.target.value })}
                                                className="flex-grow rounded-lg border-blue-200 py-1"
                                                autoFocus
                                            />
                                            <div className="flex gap-1">
                                                <button onClick={handleUpdateCategory} className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors" aria-label="Salvar categoria" title="Salvar categoria">
                                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>
                                                </button>
                                                <button onClick={() => setEditingCategory(null)} className="p-2 text-slate-400 hover:bg-slate-100 rounded-lg transition-colors" aria-label="Cancelar edição" title="Cancelar edição">
                                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <>
                                            <span className="text-slate-700 font-medium">{cat.name}</span>
                                            <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                <button 
                                                    onClick={() => setEditingCategory({ id: cat.id, name: cat.name })}
                                                    className="p-2 text-slate-400 hover:text-primary-600 hover:bg-blue-50 rounded-lg transition-all"
                                                    title="Editar" aria-label="Editar">
                                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                                                </button>
                                                <button 
                                                    onClick={() => handleDeleteCategory(cat.id)}
                                                    className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                                                    title="Excluir" aria-label="Excluir">
                                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                                </button>
                                            </div>
                                        </>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            </div>
        </Modal>
    );
};
