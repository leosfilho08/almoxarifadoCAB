import React, { useMemo } from 'react';
import { useData } from '../context/DataContext';
import { CatalogPage } from '../components/patrimony/CatalogPage';
import { IconBuilding } from '../components/ui/Icons';
import { refId } from '../lib/format';

const PatrimonySectors: React.FC = () => {
    const { patrimonySectors, patrimonies, addPatrimonySector, updatePatrimonySector, deletePatrimonySector } = useData();
    const counts = useMemo(() => {
        const m = new Map<string, number>();
        for (const p of patrimonies) { const id = refId(p.sector); if (id) m.set(id, (m.get(id) || 0) + 1); }
        return m;
    }, [patrimonies]);

    return (
        <CatalogPage
            title="Setores de patrimônio" subtitle="Setores aos quais os bens pertencem (ex.: Secretaria, Fundamental I)." icon={<IconBuilding />}
            noun="setor" newLabel="Novo setor" items={patrimonySectors as any}
            fields={[
                { key: 'name', label: 'Nome do setor', placeholder: 'Ex.: Secretaria', required: true },
                { key: 'description', label: 'Descrição (opcional)', type: 'textarea', placeholder: 'Uso ou observações sobre o setor' },
            ]}
            secondary={(s) => s.description}
            countOf={(s) => counts.get(s.id) || 0}
            onAdd={(d) => addPatrimonySector(d as any)}
            onUpdate={(d) => updatePatrimonySector(d as any)}
            onDelete={deletePatrimonySector}
        />
    );
};

export default PatrimonySectors;
