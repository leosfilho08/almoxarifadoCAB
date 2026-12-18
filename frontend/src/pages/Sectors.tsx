import React, { useState, useEffect } from 'react';
import { useData } from '../context/DataContext';
import type { Sector } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import toast from 'react-hot-toast';
import { qrDataUrl } from '../lib/qr';
import { useQrBaseUrl } from '../lib/publicUrl';
import { regenerateSectorToken } from '../lib/api';
import { printHtml, absoluteLogo } from '../lib/print';
import { PerSheet, SHEET_OPTIONS, posterSheetsCss, renderPosterSheets, renderSectorPoster } from '../lib/sectorPoster';
import { Segmented } from '../components/ui/Common';
import { useRetiradaTexto } from '../lib/pickupDays';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { useConfirm } from '../components/ui/ConfirmProvider';
import { copiarTexto } from '../lib/clipboard';
import { IconCopy, IconExternal } from '../components/ui/Icons';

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
    const pickupText = useRetiradaTexto();
    const [gerando, setGerando] = useState('');

    const linkDoSetor = (sector: any) => (sector.requestToken ? `${qrBase.base}/solicitar/${sector.requestToken}` : '');

    /** Copia o link do pedido do setor (o mesmo do QR Code) para mandar por WhatsApp ou e-mail. */
    const copiarLink = async (sector: any) => {
        const url = linkDoSetor(sector);
        if (!url) { toast.error('Este setor ainda não tem código. Clique em "Novo código".'); return; }
        if (await copiarTexto(url)) toast.success(`Link do setor ${sector.name} copiado.`);
        else toast.error('Não consegui copiar. Use "Abrir" e copie o endereço do navegador.');
    };
    /** Abre o formulário do setor em outra aba, do jeito que o funcionário vê no celular. */
    const abrirLink = (sector: any) => {
        const url = linkDoSetor(sector);
        if (!url) { toast.error('Este setor ainda não tem código. Clique em "Novo código".'); return; }
        window.open(url, '_blank', 'noopener');
    };

    /** Cartaz A5 com timbrado e o QR Code para o funcionário pedir material sem senha. */
    const imprimirCartaz = async (sector: any) => {
        const token = (sector as any).requestToken;
        if (!token) { toast.error('Este setor ainda não tem código. Clique em "Novo código".'); return; }
        const url = `${qrBase.base}/solicitar/${token}`;
        const qr = await qrDataUrl(url, 900);
        printHtml({
            title: `Pedido de material — ${sector.name}`,
            extraCss: posterSheetsCss(1),
            bodyHtml: renderPosterSheets([renderSectorPoster({ sectorName: sector.name, qr, url, logoUrl: absoluteLogo(), pickupText })], 1).html,
        });
    };

    // ---- Imprimir os cartazes de vários setores de uma vez ----
    const [loteAberto, setLoteAberto] = useState(false);
    const [loteSel, setLoteSel] = useState<string[]>([]);
    const [porFolha, setPorFolha] = useState<PerSheet>(() => (Number(localStorage.getItem('gap-cartaz-por-folha')) as PerSheet) || 4);
    const [copias, setCopias] = useState(1);
    const [imprimindo, setImprimindo] = useState(false);
    const comCodigo = (sectors as any[]).filter((s) => s.requestToken).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    const semCodigo = (sectors as any[]).filter((s) => !s.requestToken);
    const abrirLote = () => { setLoteSel(comCodigo.map((s) => s.id)); setLoteAberto(true); };
    const escolhidos = comCodigo.filter((s) => loteSel.includes(s.id));
    const totalCartazes = escolhidos.length * Math.max(1, copias);
    const totalFolhas = Math.ceil(totalCartazes / porFolha);

    const imprimirLote = async () => {
        if (!escolhidos.length) { toast.error('Escolha ao menos um setor.'); return; }
        if (qrBase.isLocal && !(await confirm({ title: 'Endereço só funciona neste computador', message: `Os QR Codes vão apontar para ${qrBase.base}, que só funciona neste computador.\nCelulares não conseguirão abrir.`, confirmLabel: 'Imprimir mesmo assim' }))) return;
        setImprimindo(true);
        try {
            const logoUrl = absoluteLogo();
            const posters: string[] = [];
            for (const s of escolhidos) {
                const url = `${qrBase.base}/solicitar/${s.requestToken}`;
                const qr = await qrDataUrl(url, 600);
                const html = renderSectorPoster({ sectorName: s.name, qr, url, logoUrl, pickupText });
                for (let i = 0; i < Math.max(1, copias); i++) posters.push(html);
            }
            localStorage.setItem('gap-cartaz-por-folha', String(porFolha));
            printHtml({ title: 'Cartazes de pedido de material', extraCss: posterSheetsCss(porFolha), bodyHtml: renderPosterSheets(posters, porFolha).html });
            setLoteAberto(false);
        } catch (e: any) { toast.error(e.message || 'Não foi possível gerar os cartazes.'); }
        finally { setImprimindo(false); }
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
                <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={abrirLote} disabled={!comCodigo.length} data-testid="cartazes-lote">Imprimir todos os cartazes</Button>
                    <Button onClick={openAddModal}>Novo Setor</Button>
                </div>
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
                            <div className="min-w-0">
                                <p className="text-gray-800 font-medium">{sector.name}</p>
                                <p className="truncate font-mono text-xs text-gray-500" data-testid={`link-setor-${sector.id}`}>{linkDoSetor(sector) ? `/solicitar/${(sector as any).requestToken}` : 'sem código — clique em "Novo código"'}</p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <Button variant="outline" className="min-h-[36px] px-3 py-1.5 text-xs" icon={<IconCopy className="h-3.5 w-3.5" />} onClick={() => copiarLink(sector)} data-testid={`copiar-link-${sector.id}`} title="Copia o link do pedido deste setor">Copiar link</Button>
                                <Button variant="outline" className="min-h-[36px] px-3 py-1.5 text-xs" icon={<IconExternal className="h-3.5 w-3.5" />} onClick={() => abrirLink(sector)} data-testid={`abrir-link-${sector.id}`} title="Abre o pedido deste setor em outra aba">Abrir</Button>
                                <Button variant="outline" className="min-h-[36px] px-3 py-1.5 text-xs" onClick={() => imprimirCartaz(sector)}>Cartaz com QR</Button>
                                <Button variant="ghost" className="min-h-[36px] px-3 py-1.5 text-xs" loading={gerando === sector.id} onClick={() => novoCodigo(sector)}>Novo código</Button>
                                <Button variant="secondary" className="min-h-[36px] px-3 py-1.5 text-xs" onClick={() => openEditModal(sector)}>Editar</Button>
                                <Button variant="danger" className="min-h-[36px] px-3 py-1.5 text-xs" onClick={() => setDeletingSector(sector)}>Excluir</Button>
                            </div>
                        </li>
                    ))}
                </ul>
            </Card>

            <Modal isOpen={loteAberto} onClose={() => setLoteAberto(false)} title="Imprimir cartazes dos setores" subtitle="Escolha os setores e quantos cartazes cabem em cada folha" size="md"
                footer={<div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm text-gray-600" data-testid="lote-resumo">{totalCartazes} cartaz(es) · {totalFolhas} folha(s)</span>
                    <div className="flex gap-2"><Button variant="secondary" onClick={() => setLoteAberto(false)}>Cancelar</Button>
                        <Button onClick={imprimirLote} loading={imprimindo} disabled={!escolhidos.length} data-testid="lote-imprimir">Imprimir</Button></div>
                </div>}>
                <div className="space-y-4">
                    <div>
                        <p className="field-label">Cartazes por folha</p>
                        <Segmented value={String(porFolha)} onChange={(v) => setPorFolha(Number(v) as PerSheet)} options={SHEET_OPTIONS.map((o) => ({ value: String(o.value), label: <span data-testid={`por-folha-${o.value}`}>{o.label}</span> }))} />
                        <p className="mt-1.5 text-xs text-gray-500">{SHEET_OPTIONS.find((o) => o.value === porFolha)?.hint}</p>
                    </div>
                    <Input label="Cópias de cada setor" type="number" min={1} max={20} value={copias} onChange={(e) => setCopias(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} />
                    <div>
                        <div className="mb-1.5 flex items-center justify-between">
                            <p className="field-label !mb-0">Setores ({escolhidos.length} de {comCodigo.length})</p>
                            <div className="flex gap-1"><Button size="sm" variant="outline" onClick={() => setLoteSel(comCodigo.map((s) => s.id))}>Todos</Button><Button size="sm" variant="ghost" onClick={() => setLoteSel([])}>Limpar</Button></div>
                        </div>
                        <ul className="max-h-60 overflow-y-auto divide-y divide-gray-100 rounded-xl border border-gray-200" data-testid="lote-setores">
                            {comCodigo.map((s) => (
                                <li key={s.id}><label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-gray-50">
                                    <input type="checkbox" className="h-4 w-4 accent-primary-600" checked={loteSel.includes(s.id)} onChange={() => setLoteSel((p) => p.includes(s.id) ? p.filter((x) => x !== s.id) : [...p, s.id])} />
                                    <span className="text-sm font-medium text-gray-800">{s.name}</span></label></li>
                            ))}
                        </ul>
                        {semCodigo.length > 0 && <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">Sem código, não entram: {semCodigo.map((s: any) => s.name).join(', ')}. Use “Novo código” em cada um.</p>}
                    </div>
                </div>
            </Modal>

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