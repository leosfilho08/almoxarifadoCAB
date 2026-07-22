
import React, { createContext, useContext, ReactNode } from 'react';
import { useData as useDataHook, UseDataReturnType } from '../hooks/useData';

interface DataContextValue {
    data: UseDataReturnType;
    isLoading: boolean;
}

const DataContext = createContext<DataContextValue | undefined>(undefined);

export const DataProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    // FIX: Changed from destructuring to keep the full data object from the hook.
    // This ensures that `data` provided to the context has the correct `UseDataReturnType` type.
    const data = useDataHook();
    
    return (
        <DataContext.Provider value={{ data, isLoading: data.isLoading }}>
            {children}
        </DataContext.Provider>
    );
};

export const useData = (): UseDataReturnType => {
    const context = useContext(DataContext);
    if (!context) {
        throw new Error('useData must be used within a DataProvider');
    }
    return context.data;
};

export const useIsDataLoading = (): boolean => {
    const context = useContext(DataContext);
    if (!context) {
        throw new Error('useIsDataLoading must be used within a DataProvider');
    }
    return context.isLoading;
};
