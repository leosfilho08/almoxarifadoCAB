import React, { useState } from 'react';
import { useData } from '../context/DataContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { useConfirm } from '../components/ui/ConfirmProvider';

const PatrimonyResponsibles: React.FC = () => {
    const confirm = useConfirm();
    const { patrimonyResponsibles, addPatrimonyResponsible, updatePatrimonyResponsible, deletePatrimonyResponsible } = useData();
    
    const [searchTerm, setSearchTerm] = useState('');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingResponsible, setEditingResponsible] = useState<any>(null);
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    const filteredResponsibles = patrimonyResponsibles.filter(r => 
        r.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.email?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const openModal = (responsible?: any) => {
        if (responsible) {
            setEditingResponsible(responsible);
            setName(responsible.name);
            setEmail(responsible.email || '');
            setPhone(responsible.phone || '');
        } else {
            setEditingResponsible(null);
            setName('');
            setEmail('');
            setPhone('');
        }
        setIsModalOpen(true);
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            if (editingResponsible) {
                await updatePatrimonyResponsible({ ...editingResponsible, name, email, phone });
            } else {
                await addPatrimonyResponsible({ name, email, phone });
            }
            setIsModalOpen(false);
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (await confirm('Tem certeza que deseja remover este responsável?')) {
            await deletePatrimonyResponsible(id);
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-3xl font-black text-slate-900 tracking-tight">Responsáveis por Patrimônio</h1>
                    <p className="text-slate-500 font-medium mt-1">Gerencie as pessoas que podem receber a carga de um patrimônio.</p>
                </div>
                <Button onClick={() => openModal()} className="bg-primary-600 text-white hover:bg-primary-700 shadow-lg text-white rounded-2xl px-6 py-3 flex items-center gap-2">
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                    </svg>
                    Novo Responsável
                </Button>
            </div>

            <Card className="p-4 border-0 shadow-xl rounded-3xl overflow-visible">
                <div className="relative mb-6">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400">
                        <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                    </div>
                    <Input
                        placeholder="Buscar responsável por nome ou email..."
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                        className="pl-11 bg-slate-50/50 border-slate-100 focus:bg-white focus:ring-indigo-100 transition-all rounded-2xl"
                    />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredResponsibles.map(responsible => (
                        <div key={responsible.id || (responsible as any)._id} className="group p-5 bg-white border border-slate-100 rounded-3xl shadow-sm hover:shadow-md hover:border-indigo-100 transition-all relative overflow-hidden">
                            <div className="absolute top-0 right-0 p-3 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                <button onClick={() => openModal(responsible)} className="p-2 bg-indigo-50 text-indigo-600 rounded-xl hover:bg-indigo-600 hover:text-white transition-all shadow-sm" aria-label="Editar" title="Editar">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                    </svg>
                                </button>
                                <button onClick={() => handleDelete(responsible.id)} className="p-2 bg-red-50 text-red-600 rounded-xl hover:bg-red-600 hover:text-white transition-all shadow-sm" aria-label="Excluir" title="Excluir">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                    </svg>
                                </button>
                            </div>
                            
                            <div className="flex items-start gap-4">
                                <div className="p-3 bg-indigo-50 text-indigo-500 rounded-2xl">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                    </svg>
                                </div>
                                <div>
                                    <h3 className="font-bold text-slate-800 text-lg leading-tight mb-1">{responsible.name}</h3>
                                    <div className="text-slate-500 text-sm space-y-1">
                                    	{responsible.email && <p className="truncate">📧 {responsible.email}</p>}
                                    	{responsible.phone && <p>📞 {responsible.phone}</p>}
                                    	{!responsible.email && !responsible.phone && <p>Sem contato</p>}
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                    
                    {filteredResponsibles.length === 0 && (
                        <div className="col-span-full py-12 text-center">
                            <div className="bg-slate-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-300">
                                <svg xmlns="http://www.w3.org/2000/svg" className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                </svg>
                            </div>
                            <p className="text-slate-400 font-bold uppercase tracking-widest text-sm">Nenhum responsável encontrado</p>
                        </div>
                    )}
                </div>
            </Card>

            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={editingResponsible ? 'Editar Responsável' : 'Novo Responsável'}
            >
                <form onSubmit={handleSave} className="space-y-4">
                    <Input
                        label="Nome (ex: Prof. Carlos)"
                        value={name}
                        onChange={e => setName(e.target.value)}
                        required
                        placeholder="Digite o nome..."
                        className="rounded-xl border-slate-200 focus:ring-indigo-100"
                    />
                    <Input
                        label="Email (opcional)"
                        type="email"
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        placeholder="email@escola.com"
                        className="rounded-xl border-slate-200 focus:ring-indigo-100"
                    />
                    <Input
                        label="Telefone (opcional)"
                        value={phone}
                        onChange={e => setPhone(e.target.value)}
                        placeholder="(00) 00000-0000"
                        className="rounded-xl border-slate-200 focus:ring-indigo-100"
                    />
                    <div className="flex justify-end gap-3 mt-6">
                        <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)} className="rounded-xl px-6">
                            Cancelar
                        </Button>
                        <Button type="submit" disabled={isSaving} className="bg-primary-600 text-white hover:bg-primary-700 text-white rounded-xl px-8 shadow-lg">
                            {isSaving ? 'Salvando...' : 'Salvar Responsável'}
                        </Button>
                    </div>
                </form>
            </Modal>
        </div>
    );
};

export default PatrimonyResponsibles;
