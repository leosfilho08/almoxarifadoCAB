import React, { useMemo } from 'react';
import { useData } from '../context/DataContext';
import { CatalogPage } from '../components/patrimony/CatalogPage';
import { IconUsers } from '../components/ui/Icons';
import { refId } from '../lib/format';

const PatrimonyResponsibles: React.FC = () => {
    const { patrimonyResponsibles, patrimonies, addPatrimonyResponsible, updatePatrimonyResponsible, deletePatrimonyResponsible } = useData();
    const counts = useMemo(() => {
        const m = new Map<string, number>();
        for (const p of patrimonies) { const id = refId(p.responsible); if (id) m.set(id, (m.get(id) || 0) + 1); }
        return m;
    }, [patrimonies]);

    return (
        <CatalogPage
            title="Responsáveis pelo patrimônio" subtitle="Pessoas que podem receber a carga (guarda) de um bem." icon={<IconUsers />}
            noun="responsável" newLabel="Novo responsável" items={patrimonyResponsibles as any}
            fields={[
                { key: 'name', label: 'Nome completo', placeholder: 'Ex.: Maria Souza', required: true },
                { key: 'email', label: 'E-mail (opcional)', type: 'email', placeholder: 'nome@exemplo.com.br' },
                { key: 'phone', label: 'Telefone / ramal (opcional)', type: 'tel' },
            ]}
            secondary={(r) => [r.email, r.phone].filter(Boolean).join(' · ')}
            countOf={(r) => counts.get(r.id) || 0}
            onAdd={(d) => addPatrimonyResponsible(d as any)}
            onUpdate={(d) => updatePatrimonyResponsible(d as any)}
            onDelete={deletePatrimonyResponsible}
        />
    );
};

export default PatrimonyResponsibles;
