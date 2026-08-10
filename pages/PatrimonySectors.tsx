import React, { useState } from 'react';
import { useData } from '../context/DataContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { PatrimonyStatus } from '../types';
import { compressImageToDataURL } from '../lib/image';
import { printPatrimonySectorFicha } from '../lib/patrimonyFicha';
import toast from 'react-hot-toast';

const PatrimonySectors: React.FC = () => {
    const { patrimonySectors, patrimonyResponsibles, patrimonies, addPatrimonySector, updatePatrimonySector, deletePatrimonySector } = useData();
    
    const [searchTerm, setSearchTerm] = useState('');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingSector, setEditingSector] = useState<any>(null);
    
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [responsibleManager, setResponsibleManager] = useState('');
    const [administrativeManager, setAdministrativeManager] = useState('');
    const [environmentPhoto, setEnvironmentPhoto] = useState('');
    
    const [isSaving, setIsSaving] = useState(false);

    const filteredSectors = patrimonySectors.filter(s => 
        s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.description?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const openModal = (sector?: any) => {
        if (sector) {
            setEditingSector(sector);
            setName(sector.name);
            setDescription(sector.description || '');
            setResponsibleManager(typeof sector.responsibleManager === 'object' && sector.responsibleManager !== null ? (sector.responsibleManager.id || sector.responsibleManager._id) : (sector.responsibleManager || ''));
            setAdministrativeManager(sector.administrativeManager || '');
            setEnvironmentPhoto(sector.environmentPhoto || '');
        } else {
            setEditingSector(null);
            setName('');
            setDescription('');
            setResponsibleManager('');
            setAdministrativeManager('');
            setEnvironmentPhoto('');
        }
        setIsModalOpen(true);
    };

    const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            // Comprime no navegador antes de guardar: fotos de celular
            // facilmente passam de 2-3MB e estourariam o limite da API.
            const compressed = await compressImageToDataURL(file);
            setEnvironmentPhoto(compressed);
        } catch (error: any) {
            toast.error(error.message || 'Erro ao processar a imagem selecionada.');
        }
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            const payload = {
                name,
                description,
                responsibleManager: responsibleManager || undefined,
                administrativeManager,
                environmentPhoto
            };
            if (editingSector) {
                await updatePatrimonySector({ ...editingSector, ...payload });
            } else {
                await addPatrimonySector(payload);
            }
            setIsModalOpen(false);
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (window.confirm('Tem certeza que deseja remover este setor?')) {
            await deletePatrimonySector(id);
        }
    };

    const generateSectorReport = (sector: any) => {
        // Encontra tudo que está atualmente neste setor e não foi baixado
        const sectorPatrimonies = patrimonies.filter(p => {
            const pSectorId = typeof p.sector === 'object' && p.sector !== null ? ((p.sector as any).id || (p.sector as any)._id) : p.sector;
            return pSectorId === sector.id && p.status !== PatrimonyStatus.Discharged;
        });

        // Resolve nome do responsável
        const respName = typeof sector.responsibleManager === 'object' && sector.responsibleManager !== null
            ? sector.responsibleManager.name
            : patrimonyResponsibles.find(r => r.id === sector.responsibleManager)?.name || '_________________________________';

        printPatrimonySectorFicha(sector, sectorPatrimonies, respName);
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-3xl font-black text-gray-900 tracking-tight">Setores de Patrimônio</h1>
                    <p className="text-gray-500 font-medium mt-1">Gerencie os locais específicos para alocação de bens (ex: Salas, Depósitos).</p>
                </div>
                <Button onClick={() => openModal()} className="gradient-indigo shadow-lg text-white rounded-2xl px-6 py-3 flex items-center gap-2">
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                    </svg>
                    Novo Setor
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
                        placeholder="Buscar setores por nome ou descrição..."
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                        className="pl-11 bg-slate-50/50 border-slate-100 focus:bg-white focus:ring-indigo-100 transition-all rounded-2xl"
                    />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredSectors.map(sector => (
                        <div key={sector.id || (sector as any)._id} className="group p-5 bg-white border border-slate-100 rounded-3xl shadow-sm hover:shadow-sm hover:border-indigo-100 transition-all relative overflow-hidden">
                            <div className="absolute top-0 right-0 p-3 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                <button onClick={() => openModal(sector)} className="p-2 bg-indigo-50 text-indigo-600 rounded-xl hover:bg-indigo-600 hover:text-white transition-all shadow-sm">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                    </svg>
                                </button>
                                <button onClick={() => handleDelete(sector.id)} className="p-2 bg-apple-red/10 text-apple-red rounded-xl hover:bg-red-600 hover:text-white transition-all shadow-sm">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                    </svg>
                                </button>
                            </div>
                            
                            <div className="flex items-start gap-4">
                                {sector.environmentPhoto ? (
                                    <img src={sector.environmentPhoto} alt={sector.name} className="w-12 h-12 rounded-2xl object-cover border border-slate-100 shrink-0" />
                                ) : (
                                    <div className="p-3 bg-indigo-50 text-indigo-500 rounded-2xl" title="Sem foto do ambiente">
                                        <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                                        </svg>
                                    </div>
                                )}
                                <div className="flex-1">
                                    <h3 className="font-bold text-gray-900 text-lg leading-tight mb-1">{sector.name}</h3>
                                    <p className="text-gray-500 text-[13px] line-clamp-2">{sector.description || 'Sem descrição.'}</p>
                                </div>
                            </div>
                            <div className="mt-4 pt-4 border-t border-slate-50 flex justify-between items-center">
                                <div className="text-[11px] font-medium text-slate-400">
                                    {typeof sector.responsibleManager === 'object' && sector.responsibleManager !== null ? sector.responsibleManager.name : (patrimonyResponsibles.find(r => r.id === sector.responsibleManager)?.name || 'Sem Responsável')}
                                </div>
                                <button onClick={() => generateSectorReport(sector)} className="text-[12px] font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" /></svg>
                                    Gerar Ficha
                                </button>
                            </div>
                        </div>
                    ))}
                    
                    {filteredSectors.length === 0 && (
                        <div className="col-span-full py-12 text-center">
                            <div className="bg-gray-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-300">
                                <svg xmlns="http://www.w3.org/2000/svg" className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                </svg>
                            </div>
                            <p className="text-slate-400 font-bold uppercase tracking-wider text-[13px]">Nenhum setor encontrado</p>
                        </div>
                    )}
                </div>
            </Card>

            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={editingSector ? 'Editar Setor' : 'Novo Setor de Patrimônio'}
            >
                <form onSubmit={handleSave} className="space-y-4">
                    <Input
                        label="Nome do Setor (ex: Sala 01)"
                        value={name}
                        onChange={e => setName(e.target.value)}
                        required
                        placeholder="Digite o nome do setor..."
                        className="rounded-xl border-slate-200 focus:ring-indigo-100"
                    />
                    
                    <SearchableSelect
                        label="Responsável pelo Setor (Assinatura)"
                        value={responsibleManager}
                        onChange={setResponsibleManager}
                        options={[
                            { value: '', label: 'Nenhum Responsável Específico' },
                            ...[...patrimonyResponsibles].sort((a, b) => a.name.localeCompare(b.name)).map(r => ({ value: r.id, label: r.name })),
                        ]}
                        emptyText="Nenhum responsável encontrado."
                    />
                    
                    <Input
                        label="Nome do(a) Gerente Administrativo(a)"
                        value={administrativeManager}
                        onChange={e => setAdministrativeManager(e.target.value)}
                        placeholder="Opcional. Ex: Maria Silva"
                        className="rounded-xl border-slate-200 focus:ring-indigo-100"
                    />

                    <div>
                        <label className="block text-[13px] font-bold text-gray-600 mb-1">Foto do Ambiente (Aparecerá na Ficha)</label>
                        {environmentPhoto ? (
                            <div className="relative mb-2 inline-block">
                                <img src={environmentPhoto} alt="Preview" className="h-32 rounded-xl object-cover border border-slate-200 shadow-sm" />
                                <button type="button" onClick={() => setEnvironmentPhoto('')} className="absolute -top-2 -right-2 bg-white text-apple-red rounded-full p-1 shadow-md hover:bg-apple-red hover:text-white transition-colors">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                </button>
                            </div>
                        ) : (
                            <Input 
                                type="file" 
                                accept="image/*" 
                                onChange={handlePhotoUpload} 
                                className="text-[13px]"
                            />
                        )}
                    </div>

                    <div>
                        <label className="block text-[13px] font-bold text-gray-600 mb-1">Descrição (opcional)</label>
                        <textarea
                            value={description}
                            onChange={e => setDescription(e.target.value)}
                            className="w-full bg-gray-50 border border-slate-200 rounded-xl p-3 text-gray-900 focus:ring-2 focus:ring-indigo-100 outline-none min-h-[80px] transition-all text-sm"
                            placeholder="Descreva o uso ou localização desta sala..."
                        />
                    </div>
                    <div className="flex justify-end gap-3 mt-6">
                        <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)} className="rounded-xl px-6">
                            Cancelar
                        </Button>
                        <Button type="submit" disabled={isSaving} className="gradient-indigo text-white rounded-xl px-8 shadow-lg">
                            {isSaving ? 'Salvando...' : 'Salvar Setor'}
                        </Button>
                    </div>
                </form>
            </Modal>
        </div>
    );
};

export default PatrimonySectors;
