import React, { useMemo } from 'react';
import { useData } from '../context/DataContext';
import { CatalogPage } from '../components/patrimony/CatalogPage';
import { IconMapPin } from '../components/ui/Icons';
import { refId } from '../lib/format';

const PatrimonyLocations: React.FC = () => {
    const { patrimonyLocations, patrimonies, addPatrimonyLocation, updatePatrimonyLocation, deletePatrimonyLocation } = useData();
    const counts = useMemo(() => {
        const m = new Map<string, number>();
        for (const p of patrimonies) { const id = refId(p.location); if (id) m.set(id, (m.get(id) || 0) + 1); }
        return m;
    }, [patrimonies]);

    return (
        <CatalogPage
            title="Locais de patrimônio" subtitle="Locais físicos onde os bens ficam (ex.: Sala 01, Diretoria, Depósito)." icon={<IconMapPin />}
            noun="local" newLabel="Novo local" items={patrimonyLocations as any}
            fields={[
                { key: 'name', label: 'Nome do local', placeholder: 'Ex.: Sala 01', required: true },
                { key: 'description', label: 'Descrição (opcional)', type: 'textarea', placeholder: 'Andar, bloco ou referência' },
            ]}
            secondary={(l) => l.description}
            countOf={(l) => counts.get(l.id) || 0}
            onAdd={(d) => addPatrimonyLocation(d as any)}
            onUpdate={(d) => updatePatrimonyLocation(d as any)}
            onDelete={deletePatrimonyLocation}
        />
    );
};

export default PatrimonyLocations;
