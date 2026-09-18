import React, { createContext, useContext, ReactNode } from 'react';
import { useData as useDataHook, UseDataReturnType } from '../hooks/useData';

const DataContext = createContext<UseDataReturnType | undefined>(undefined);

export const DataProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const data = useDataHook(); // o hook já devolve um objeto memorizado
    return <DataContext.Provider value={data}>{children}</DataContext.Provider>;
};

export const useData = (): UseDataReturnType => {
    const context = useContext(DataContext);
    if (!context) throw new Error('useData must be used within a DataProvider');
    return context;
};

export const useIsDataLoading = (): boolean => useData().isLoading;
