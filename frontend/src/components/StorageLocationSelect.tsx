import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { SearchSelect } from './ui/SearchSelect';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Select } from './ui/Select';
import { useData } from '../context/DataContext';

export const LOCAL_KINDS = ['Armário', 'Prateleira', 'Gaveta', 'Estante', 'Caixa', 'Outro'] as const;

/** Nome legível de um local ("Armário 7"), ou vazio. */
export const useStorageName = () => {
    const { storageLocations } = useData();
    const map = React.useMemo(() => new Map(storageLocations.map((l) => [l.id, l])), [storageLocations]);
    return (id?: string | null) => (id ? map.get(id)?.name || '' : '');
};

/**
 * Escolher onde o item fica guardado (armário, prateleira...). Quem pode cadastrar produtos
 * também cria o local na hora, sem sair da tela.
 */
export const StorageLocationSelect: React.FC<{
    value: string; onChange: (id: string) => void; label?: string; disabled?: boolean; allowCreate?: boolean; className?: string;
}> = ({ value, onChange, label, disabled, allowCreate = true, className }) => {
    const { storageLocations, addStorageLocation } = useData();
    const [criar, setCriar] = useState<{ nome: string } | null>(null);
    const [kind, setKind] = useState<string>('Armário');
    const [nome, setNome] = useState('');
    const [salvando, setSalvando] = useState(false);

    const salvar = async () => {
        if (!nome.trim()) { toast.error('Informe o nome (ex.: Armário 7).'); return; }
        setSalvando(true);
        try {
            const novo = await addStorageLocation({ name: nome.trim(), kind });
            toast.success(`${novo.kind || kind} "${novo.name}" criado.`);
            onChange(novo.id); setCriar(null);
        } catch (e: any) { toast.error(e.message); } finally { setSalvando(false); }
    };

    return (
        <>
            <SearchSelect
                label={label} value={value} onChange={onChange} disabled={disabled} className={className}
                placeholder="Onde fica guardado..." searchPlaceholder="Buscar armário ou prateleira..."
                emptyText="Nenhum local com esse nome." clearLabel="Sem localização"
                options={storageLocations.map((l) => ({ value: l.id, label: l.name, description: `${l.kind}${l.itemCount != null ? ` · ${l.itemCount} item(ns)` : ''}${l.note ? ` · ${l.note}` : ''}`, keywords: l.kind }))}
                footer={allowCreate ? (close, term) => (
                    <button type="button" className="w-full border-t border-gray-100 px-3 py-2.5 text-left text-sm font-bold text-primary-700 hover:bg-primary-50"
                        onClick={() => { setNome(term.trim()); setKind('Armário'); setCriar({ nome: term }); close(); }}>
                        ＋ Cadastrar novo local{term.trim() ? ` “${term.trim()}”` : ''}
                    </button>
                ) : undefined}
            />
            <Modal isOpen={!!criar} onClose={() => setCriar(null)} size="sm" title="Novo local de armazenamento"
                footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setCriar(null)} disabled={salvando}>Cancelar</Button><Button onClick={salvar} loading={salvando}>Criar local</Button></div>}>
                <div className="space-y-3">
                    <Select label="Tipo" value={kind} onChange={(e) => setKind(e.target.value)}>{LOCAL_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}</Select>
                    <Input label="Nome" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Armário 7 · Prateleira B" autoFocus
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); salvar(); } }} />
                    <p className="text-xs text-gray-500">Depois, em <b>Etiquetas → Armários e prateleiras</b>, você escolhe quais itens ficam nele e imprime o QR Code.</p>
                </div>
            </Modal>
        </>
    );
};
