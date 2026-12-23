/** Filtros da lista de entradas. */

import React from 'react';
import { SupplierPicker } from '../../components/SupplierPicker';
import { Input } from '../../components/ui/Input';

import { SearchIcon, FilterIcon, XMarkIcon } from './icons';

export interface EntryFiltersProps {
    searchTerm: string; setSearchTerm: (v: string) => void;
    filterSupplierId: string; setFilterSupplierId: (v: string) => void;
    startDate: string; setStartDate: (v: string) => void;
    endDate: string; setEndDate: (v: string) => void;
    valorMin: string; setValorMin: (v: string) => void;
    valorMax: string; setValorMax: (v: string) => void;
    somenteConsumo: boolean; setSomenteConsumo: (v: boolean) => void;
    hasActiveFilters: boolean;
    clearFilters: () => void;
}

export const EntryFilters: React.FC<EntryFiltersProps> = ({ searchTerm, setSearchTerm, filterSupplierId, setFilterSupplierId, startDate, setStartDate, endDate, setEndDate, valorMin, setValorMin, valorMax, setValorMax, somenteConsumo, setSomenteConsumo, hasActiveFilters, clearFilters }) => (
    <div className="p-3 sm:p-4 bg-gray-50 border-b border-gray-100">
        <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-gray-600 whitespace-nowrap">
                <FilterIcon />
                Filtros
                {hasActiveFilters && (
                    <span className="bg-primary-100 text-primary-700 text-xs font-bold px-2 py-0.5 rounded-full whitespace-nowrap">
                        {[searchTerm, filterSupplierId, startDate, endDate, valorMin, valorMax].filter(Boolean).length} ativo(s)
                    </span>
                )}
            </div>
            {hasActiveFilters && (
                <button onClick={clearFilters} className="flex items-center gap-1 text-xs text-red-500 hover:text-red-700 font-semibold transition-colors whitespace-nowrap">
                    <XMarkIcon /> Limpar tudo
                </button>
            )}
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Input
                containerClassName="col-span-2 md:col-span-1"
                label="Pesquisar"
                placeholder="Buscar por nota ou fornecedor..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="bg-white"
                icon={<SearchIcon />}
            />
            <div className="col-span-2 md:col-span-1"><SupplierPicker value={filterSupplierId} onChange={setFilterSupplierId} allowAll /></div>
            <Input
                type="date"
                label="Data Inicial"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                className="bg-white"
            />
            <Input
                type="date"
                label="Data Final"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                className="bg-white"
            />
            <Input label="Valor a partir de (R$)" value={valorMin} onChange={e => setValorMin(e.target.value)} placeholder="Ex.: 500" inputMode="decimal" className="bg-white" data-testid="e-vmin" />
            <Input label="Valor até (R$)" value={valorMax} onChange={e => setValorMax(e.target.value)} placeholder="Ex.: 800,00" inputMode="decimal" className="bg-white" data-testid="e-vmax" />
        </div>
        <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-gray-600">
            <input type="checkbox" className="h-4 w-4 accent-amber-500" checked={somenteConsumo} onChange={e => setSomenteConsumo(e.target.checked)} />
            Só notas com itens de uso e consumo
        </label>
    </div>
);
