import React, { useState, useEffect } from 'react';
import { useData } from '../context/DataContext';
import type { Sector } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import toast from 'react-hot-toast';
import { qrDataUrl } from '../lib/qr';
import { useQrBaseUrl } from '../lib/publicUrl';
import { regenerateSectorToken } from '../lib/api';
import { printHtml, escapeHtml } from '../lib/print';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { useConfirm } from '../components/ui/ConfirmProvider';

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
    const confirm = useConfirm();
    const { sectors, addSector, updateSector, deleteSector, refresh } = useData();
    const qrBase = useQrBaseUrl();
    const [gerando, setGerando] = useState('');

    /** Cartaz A4 com o QR Code para o funcionário pedir material sem senha. */
    const imprimirCartaz = async (sector: any) => {
        const token = (sector as any).requestToken;
        if (!token) { toast.error('Este setor ainda não tem código. Clique em "Novo código".'); return; }
        const url = `${qrBase.base}/solicitar/${token}`;
        const qr = await qrDataUrl(url, 900);
        printHtml({
            title: `Pedido de material — ${sector.name}`,
            bodyHtml: `<div style="text-align:center;font-family:Arial,Helvetica,sans-serif;padding:8mm">
                <div style="font-size:13pt;font-weight:bold;letter-spacing:.15em;text-transform:uppercase;color:#9a3412">Colégio Americano Batista</div>
                <div style="font-size:30pt;font-weight:900;line-height:1.05;margin:6mm 0 2mm">Precisa de material?</div>
                <div style="font-size:15pt;color:#333;margin-bottom:6mm">Aponte a câmera do celular para o código abaixo</div>
                <img src="${qr}" style="width:110mm;height:110mm"/>
                <div style="font-size:22pt;font-weight:900;margin-top:4mm">Setor: ${escapeHtml(sector.name)}</div>
                <ol style="display:inline-block;text-align:left;font-size:13pt;line-height:1.6;margin-top:6mm">
                    <li>Escaneie o código — não precisa de senha</li>
                    <li>Escolha os materiais e a quantidade</li>
                    <li>Escreva seu nome e envie</li>
                </ol>
                <div style="font-size:11pt;color:#555;margin-top:6mm">Você recebe um número de protocolo. O almoxarifado avisa quando o pedido estiver liberado.</div>
                <div style="font-size:9pt;color:#888;margin-top:4mm">${escapeHtml(url)}</div>
            </div>`,
        });
    };

    const novoCodigo = async (sector: any) => {
        if (!(await confirm({ title: 'Gerar novo código do QR', message: `Gerar um código novo para "${sector.name}"?\nOs cartazes antigos deixarão de funcionar.`, confirmLabel: 'Gerar novo código' }))) return;
        setGerando(sector.id);
        try {
            await regenerateSectorToken(sector.id);
            await refresh(['sectors'] as any);
            toast.success('Código novo gerado. Imprima o cartaz atualizado.');
        } catch (e: any) {
            toast.error(e.message);
        } finally { setGerando(''); }
    };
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
                <div>
                    <h1 className="text-2xl font-bold text-gray-800">Setores</h1>
                    <p className="text-sm text-gray-500">Imprima o cartaz com QR e fixe no setor: o funcionário pede material pelo celular, sem senha.</p>
                </div>
                <Button onClick={openAddModal}>Novo Setor</Button>
            </div>

            <div className={`rounded-2xl border px-4 py-3 text-sm ${qrBase.isLocal ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
                {qrBase.isLocal ? (
                    <>
                        <b>Atenção:</b> o endereço atual do QR é <span className="font-mono">{qrBase.base}</span>, que só funciona neste computador.
                        Os cartazes impressos agora <b>não abririam no celular</b>. Ajuste em <b>Etiquetas → Alterar</b> ou defina <span className="font-mono">PUBLIC_URL</span> no servidor antes de imprimir.
                    </>
                ) : (
                    <>Os cartazes vão apontar para <span className="font-mono">{qrBase.base}/solicitar/…</span> — acessível pelos celulares na rede do colégio.</>
                )}
            </div>
            
            <Card>
                <ul className="divide-y divide-gray-200">
                    {sectors.map(sector => (
                        <li key={sector.id} className="p-4 flex flex-wrap justify-between items-center gap-2">
                            <span className="text-gray-800 font-medium">{sector.name}</span>
                            <div className="flex flex-wrap gap-2">
                                <Button variant="outline" className="min-h-[36px] px-3 py-1.5 text-xs" onClick={() => imprimirCartaz(sector)}>Cartaz com QR</Button>
                                <Button variant="ghost" className="min-h-[36px] px-3 py-1.5 text-xs" loading={gerando === sector.id} onClick={() => novoCodigo(sector)}>Novo código</Button>
                                <Button variant="secondary" className="min-h-[36px] px-3 py-1.5 text-xs" onClick={() => openEditModal(sector)}>Editar</Button>
                                <Button variant="danger" className="min-h-[36px] px-3 py-1.5 text-xs" onClick={() => setDeletingSector(sector)}>Excluir</Button>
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