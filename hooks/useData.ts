
import { useState, useEffect, useCallback, useRef } from 'react';
import toast from 'react-hot-toast';
import type { Product, Sector, Order, Supplier, User, Category, ProductEntry, Patrimony, PatrimonySector, PatrimonyMovement, PatrimonyLocation, PatrimonyResponsible, ImportResult } from '../types';
import { OrderStatus, Role, MovementStatus } from '../types';
import * as api from '../lib/api';
import { useAuth } from '../context/AuthContext';


// O tipo de retorno permanece o mesmo, mas a implementação agora é via API.
export interface UseDataReturnType {
    users: User[];
    products: Product[];
    sectors: Sector[];
    orders: Order[];
    suppliers: Supplier[];
    categories: Category[];
    productEntries: ProductEntry[];
    patrimonies: Patrimony[];
    patrimonySectors: PatrimonySector[];
    patrimonyLocations: PatrimonyLocation[];
    patrimonyResponsibles: PatrimonyResponsible[];
    patrimonyMovements: PatrimonyMovement[];
    productPriceStats: Map<string, ProductPriceStats>; // A lógica disto permanece no frontend
    isLoading: boolean;
    addUser: (user: Omit<User, 'id'>) => Promise<void>;
    updateUser: (user: User) => Promise<void>;
    deleteUser: (userId: string) => Promise<void>;
    updateUserPassword: (userId: string, newPassword: string) => Promise<void>;
    addProduct: (product: Omit<Product, 'id' | 'category'> & { category: string }) => Promise<Product>;
    updateProduct: (product: Omit<Product, 'category'> & { category: string }) => Promise<void>;
    deleteProduct: (productId: string) => Promise<void>;
    addSector: (sector: Omit<Sector, 'id'>) => Promise<void>;
    updateSector: (sector: Sector) => Promise<void>;
    deleteSector: (sectorId: string) => Promise<void>;
    addOrder: (order: Omit<Order, 'id' | 'status' | 'createdAt' | 'createdBy' | 'items' | 'sectorId'> & { items: { productId: string, quantity: number }[], sectorId: string }) => Promise<void>;
    updateOrderStatus: (orderId: string, status: OrderStatus, effectiveDate?: string) => Promise<void>;
    updateOrderEffectiveDate: (orderId: string, effectiveDate: string) => Promise<void>;
    updateOrderItems: (orderId: string, items: { productId: string, quantity: number }[]) => Promise<void>;
    deleteOrder: (orderId: string) => Promise<void>;
    addSupplier: (supplier: Omit<Supplier, 'id'>) => Promise<void>;
    updateSupplier: (supplier: Supplier) => Promise<void>;
    deleteSupplier: (supplierId: string) => Promise<void>;
    addCategory: (category: Omit<Category, 'id'>) => Promise<void>;
    updateCategory: (category: Category) => Promise<void>;
    deleteCategory: (categoryId: string) => Promise<void>;
    addProductEntry: (entry: Omit<ProductEntry, 'id' | 'createdAt' | 'registeredByUserId'>) => Promise<void>;
    updateProductEntry: (entry: ProductEntry) => Promise<void>; // Simplificado
    deleteProductEntry: (entryId: string) => Promise<void>;
    addPatrimony: (patrimony: Omit<Patrimony, 'id' | 'sector'> & { sector: string }) => Promise<void>;
    updatePatrimony: (patrimony: Omit<Patrimony, 'sector'> & { sector: string }) => Promise<void>;
    deletePatrimony: (id: string) => Promise<void>;
    addPatrimonySector: (sector: Omit<PatrimonySector, 'id' | 'isActive'>) => Promise<void>;
    updatePatrimonySector: (sector: PatrimonySector) => Promise<void>;
    deletePatrimonySector: (id: string) => Promise<void>;
    addPatrimonyLocation: (location: Omit<PatrimonyLocation, 'id' | 'isActive'>) => Promise<void>;
    updatePatrimonyLocation: (location: PatrimonyLocation) => Promise<void>;
    deletePatrimonyLocation: (id: string) => Promise<void>;
    addPatrimonyResponsible: (responsible: Omit<PatrimonyResponsible, 'id' | 'isActive'>) => Promise<void>;
    updatePatrimonyResponsible: (responsible: PatrimonyResponsible) => Promise<void>;
    deletePatrimonyResponsible: (id: string) => Promise<void>;
    addPatrimonyMovement: (movement: any) => Promise<void>;
    updatePatrimonyMovement: (id: string, status: string) => Promise<void>;
    deletePatrimonyMovement: (id: string) => Promise<void>;
    exportData: () => Promise<void>;
    importData: (jsonString: string) => Promise<ImportResult>;
    importPatrimoniesCSV: (file: File) => Promise<any>;
}

export interface ProductPriceStats {
    averagePrice: number;
    lastPrice: number;
    priceChangePercentage: number;
    lastPurchaseDate: Date | null;
}

export const useData = (): UseDataReturnType => {
    const { user } = useAuth();
    const [isLoading, setIsLoading] = useState(true);
    const [users, setUsers] = useState<User[]>([]);
    const [products, setProducts] = useState<Product[]>([]);
    const [sectors, setSectors] = useState<Sector[]>([]);
    const [orders, setOrders] = useState<Order[]>([]);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [productEntries, setProductEntries] = useState<ProductEntry[]>([]);
    const [patrimonies, setPatrimonies] = useState<Patrimony[]>([]);
    const [patrimonySectors, setPatrimonySectors] = useState<PatrimonySector[]>([]);
    const [patrimonyLocations, setPatrimonyLocations] = useState<PatrimonyLocation[]>([]);
    const [patrimonyResponsibles, setPatrimonyResponsibles] = useState<PatrimonyResponsible[]>([]);
    const [patrimonyMovements, setPatrimonyMovements] = useState<PatrimonyMovement[]>([]);
    const [productPriceStats, setProductPriceStats] = useState<Map<string, ProductPriceStats>>(new Map());

    const [dataVersion, setDataVersion] = useState(0);
    const refreshData = useCallback(() => setDataVersion(v => v + 1), []);

    // Ref para controlar o estado de carregamento inicial vs. atualizações em segundo plano
    const isInitialLoad = useRef(true);

    useEffect(() => {
        const loadAllData = async () => {
            if (!user) {
                // Limpa os dados se o usuário deslogar
                setUsers([]);
                setProducts([]);
                setSectors([]);
                setOrders([]);
                setSuppliers([]);
                setCategories([]);
                setProductEntries([]);
                setPatrimonies([]);
                setPatrimonySectors([]);
                setPatrimonyLocations([]);
                setPatrimonyResponsibles([]);
                setPatrimonyMovements([]);
                setIsLoading(false);
                isInitialLoad.current = true; // Prepara para o próximo login
                return;
            };

            // Mostra o loading principal apenas na primeira carga após o login
            if (isInitialLoad.current) {
                setIsLoading(true);
            }

            try {
                // Carrega todos os dados em paralelo
                const [usersData, productsData, sectorsData, ordersData, suppliersData, categoriesData, entriesData, patrimoniesData, patrimonySectorsData, patrimonyLocationsData, patrimonyResponsiblesData, patrimonyMovementsData] = await Promise.all([
                    user.role === Role.Admin ? api.getCollection<User>('users') : Promise.resolve([]),
                    api.getCollection<Product>('products?includeInactive=true'),
                    api.getCollection<Sector>('sectors'),
                    api.getCollection<Order>('orders'),
                    api.getCollection<Supplier>('suppliers'),
                    api.getCollection<Category>('categories'),
                    user.role === Role.Admin ? api.getCollection<ProductEntry>('product-entries') : Promise.resolve([]),
                    api.getCollection<Patrimony>('patrimony'),
                    api.getCollection<PatrimonySector>('patrimony-sectors'),
                    api.getCollection<PatrimonyLocation>('patrimony-locations'),
                    api.getCollection<PatrimonyResponsible>('patrimony-responsibles'),
                    api.getCollection<PatrimonyMovement>('patrimony-movements'),
                ]);

                const normalizeItem = (item: any): any => {
                    if (!item || typeof item !== 'object') return item;
                    const normalized = { ...item, id: item.id || item._id };
                    
                    // Normalize common nested objects
                    ['sector', 'category', 'supplier', 'user', 'patrimonyId', 'originSector', 'destinationSector', 'requestedBy', 'authorizedBy', 'location', 'responsible', 'patrimonySector'].forEach(field => {
                        if (normalized[field] && typeof normalized[field] === 'object') {
                            normalized[field] = normalizeItem(normalized[field]);
                        }
                    });

                    // Normalize items array in orders/entries
                    if (Array.isArray(normalized.items)) {
                        normalized.items = normalized.items.map((i: any) => {
                            if (i.productId && typeof i.productId === 'object') {
                                return { ...i, productId: normalizeItem(i.productId) };
                            }
                            return i;
                        });
                    }

                    return normalized;
                };

                const normalize = <T>(data: T[]): T[] => data.map(item => normalizeItem(item));

                setUsers(normalize(usersData));
                setProducts(normalize(productsData));
                setSectors(normalize(sectorsData));
                setOrders(normalize(ordersData));
                setSuppliers(normalize(suppliersData));
                setCategories(normalize(categoriesData.sort((a, b) => a.name.localeCompare(b.name))));
                setProductEntries(normalize(entriesData));
                setPatrimonies(normalize(patrimoniesData));
                setPatrimonySectors(normalize(patrimonySectorsData));
                setPatrimonyLocations(normalize(patrimonyLocationsData));
                setPatrimonyResponsibles(normalize(patrimonyResponsiblesData));
                setPatrimonyMovements(normalize(patrimonyMovementsData));

            } catch (error) {
                console.error("Falha ao sincronizar dados da API:", error);
                // Evita alertas em atualizações de fundo para não interromper o usuário
            } finally {
                if (isInitialLoad.current) {
                    setIsLoading(false);
                    isInitialLoad.current = false;
                }
            }
        };

        loadAllData();
    }, [user, dataVersion]);

    // Efeito para sincronização periódica (polling)
    useEffect(() => {
        if (!user) return; // Não faz polling se não estiver logado

        const intervalId = setInterval(() => {
            console.log('Sincronizando dados em segundo plano...');
            refreshData();
        }, 30000); // Sincroniza a cada 30 segundos

        return () => clearInterval(intervalId); // Limpa o intervalo ao desmontar
    }, [user, refreshData]);

    // Efeito para sincronizar quando o usuário volta para a aba/janela
    useEffect(() => {
        if (!user) return;

        const handleFocus = () => {
            console.log('Janela focada, sincronizando dados...');
            refreshData();
        };

        window.addEventListener('focus', handleFocus);
        return () => window.removeEventListener('focus', handleFocus);
    }, [user, refreshData]);
    
    // Lógica de cálculo de estatísticas (permanece no frontend)
    useEffect(() => {
        if (products.length > 0 && productEntries.length > 0) {
            const stats = new Map<string, ProductPriceStats>();
    
            products.forEach(product => {
                const priceHistory: { price: number; quantity: number; date: Date }[] = [];
                productEntries.forEach(entry => {
                    entry.items.forEach(item => {
                        // FIX: Safely check item.productId in case it was deleted in legacy data
                        if (item.productId?.id === product.id) {
                            priceHistory.push({
                                price: item.price,
                                quantity: item.quantity,
                                date: new Date(entry.issueDate),
                            });
                        }
                    });
                });
    
                if (priceHistory.length > 0) {
                    const totalValue = priceHistory.reduce((sum, item) => sum + (item.price * item.quantity), 0);
                    const totalQuantity = priceHistory.reduce((sum, item) => sum + item.quantity, 0);
                    const averagePrice = totalQuantity > 0 ? totalValue / totalQuantity : 0;
                    
                    priceHistory.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
                    
                    const lastPrice = product.price || 0;
                    const lastPurchaseDate = priceHistory.length > 0 ? new Date(priceHistory[0].date) : null;
                    
                    const priceChangePercentage = averagePrice > 0 
                        ? ((lastPrice - averagePrice) / averagePrice) * 100 
                        : 0;
    
                    stats.set(product.id, {
                        averagePrice,
                        lastPrice,
                        priceChangePercentage,
                        lastPurchaseDate,
                    });
                }
            });
    
            setProductPriceStats(stats);
        }
    }, [products, productEntries]);


    const handleApiMutation = async <T>(apiCall: () => Promise<T>): Promise<T> => {
        try {
            const result = await apiCall();
            refreshData(); // Recarrega todos os dados para manter a consistência
            return result;
        } catch (error: any) {
            console.error("Falha na operação da API:", error.message);
            toast.error(error.message || 'Erro na operação');
            throw error;
        }
    };
    
    // Mapeamento das funções do hook para chamadas da API
    const addUser = (user: Omit<User, 'id'>) => handleApiMutation(() => api.addDocument('users', user)).then(() => {});
    const updateUser = (user: User) => handleApiMutation(() => api.updateDocument('users', user)).then(() => {});
    const deleteUser = (userId: string) => handleApiMutation(() => api.deleteDocument('users', userId));
    const updateUserPassword = (userId: string, newPassword: string) => handleApiMutation(() => api.updateUserPassword(userId, newPassword));
    
    const addProduct = (product: Omit<Product, 'id' | 'quantity' | 'category'> & { category: string }) => handleApiMutation(() => api.addDocument<Product>('products', product as any));
    const updateProduct = (product: Omit<Product, 'category'> & { category: string }) => handleApiMutation(() => api.updateDocument('products', product)).then(() => {});
    const deleteProduct = (productId: string) => handleApiMutation(() => api.deleteDocument('products', productId));

    const addSector = (sector: Omit<Sector, 'id'>) => handleApiMutation(() => api.addDocument('sectors', sector)).then(() => {});
    const updateSector = (sector: Sector) => handleApiMutation(() => api.updateDocument('sectors', sector)).then(() => {});
    const deleteSector = (sectorId: string) => handleApiMutation(() => api.deleteDocument('sectors', sectorId));

    const addOrder = (order: any) => handleApiMutation(() => api.addDocument('orders', order)).then(() => {});
    const updateOrderStatus = (orderId: string, status: OrderStatus, effectiveDate?: string) => handleApiMutation(() => api.updateOrderStatus(orderId, status, effectiveDate));
    const updateOrderEffectiveDate = (orderId: string, effectiveDate: string) => handleApiMutation(() => api.updateOrderEffectiveDate(orderId, effectiveDate));
    const updateOrderItems = (orderId: string, items: { productId: string, quantity: number }[]) => handleApiMutation(() => api.updateOrderItems(orderId, items)).then(() => {});
    const deleteOrder = (orderId: string) => handleApiMutation(() => api.deleteDocument('orders', orderId));

    const addSupplier = (supplier: Omit<Supplier, 'id'>) => handleApiMutation(() => api.addDocument('suppliers', supplier)).then(() => {});
    const updateSupplier = (supplier: Supplier) => handleApiMutation(() => api.updateDocument('suppliers', supplier)).then(() => {});
    const deleteSupplier = (supplierId: string) => handleApiMutation(() => api.deleteDocument('suppliers', supplierId));
    
    const addCategory = (category: Omit<Category, 'id'>) => handleApiMutation(() => api.addDocument('categories', category)).then(() => {});
    const updateCategory = (category: Category) => handleApiMutation(() => api.updateDocument('categories', category)).then(() => {});
    const deleteCategory = (categoryId: string) => handleApiMutation(() => api.deleteCategory(categoryId));

    const addProductEntry = (entry: any) => handleApiMutation(() => api.addProductEntry(entry));
    const updateProductEntry = (entry: ProductEntry) => handleApiMutation(() => api.updateDocument('product-entries', entry)).then(() => {});
    const deleteProductEntry = (entryId: string) => handleApiMutation(() => api.deleteDocument('product-entries', entryId));

    const addPatrimony = (patrimony: any) => handleApiMutation(() => api.addDocument('patrimony', patrimony)).then(() => {});
    const updatePatrimony = (patrimony: any) => handleApiMutation(() => api.updateDocument('patrimony', patrimony)).then(() => {});
    const deletePatrimony = (id: string) => handleApiMutation(() => api.deleteDocument('patrimony', id));

    const addPatrimonySector = (sector: Omit<PatrimonySector, 'id' | 'isActive'>) => handleApiMutation(() => api.addDocument('patrimony-sectors', sector)).then(() => {});
    const updatePatrimonySector = (sector: PatrimonySector) => handleApiMutation(() => api.updateDocument('patrimony-sectors', sector)).then(() => {});
    const deletePatrimonySector = (id: string) => handleApiMutation(() => api.deleteDocument('patrimony-sectors', id));

    const addPatrimonyLocation = (location: Omit<PatrimonyLocation, 'id' | 'isActive'>) => handleApiMutation(() => api.addDocument('patrimony-locations', location)).then(() => {});
    const updatePatrimonyLocation = (location: PatrimonyLocation) => handleApiMutation(() => api.updateDocument('patrimony-locations', location)).then(() => {});
    const deletePatrimonyLocation = (id: string) => handleApiMutation(() => api.deleteDocument('patrimony-locations', id));

    const addPatrimonyResponsible = (responsible: Omit<PatrimonyResponsible, 'id' | 'isActive'>) => handleApiMutation(() => api.addDocument('patrimony-responsibles', responsible)).then(() => {});
    const updatePatrimonyResponsible = (responsible: PatrimonyResponsible) => handleApiMutation(() => api.updateDocument('patrimony-responsibles', responsible)).then(() => {});
    const deletePatrimonyResponsible = (id: string) => handleApiMutation(() => api.deleteDocument('patrimony-responsibles', id));

    const addPatrimonyMovement = (movement: any) => handleApiMutation(() => api.addDocument('patrimony-movements', movement)).then(() => {});
    const updatePatrimonyMovement = (id: string, status: string) => handleApiMutation(() => api.updateDocument('patrimony-movements', { id, status } as any)).then(() => {});
    const deletePatrimonyMovement = (id: string) => handleApiMutation(() => api.deleteDocument('patrimony-movements', id));

    const exportData = async () => {
        try {
            const data = await api.performExport();
            const jsonString = JSON.stringify(data, null, 2);
            const blob = new Blob([jsonString], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `sga_backup_${new Date().toISOString().split('T')[0]}.json`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        } catch (error: any) {
             toast.error(`Erro ao exportar dados: ${error.message}`);
        }
    };

    const importData = (jsonString: string) => handleApiMutation(() => {
        const data = JSON.parse(jsonString);
        return api.performImport(data);
    });

    const importPatrimoniesCSV = (file: File) => handleApiMutation(() => api.importPatrimoniesCSV(file));

    return {
        users, products, sectors, orders, suppliers, categories, productEntries, patrimonies, patrimonySectors, patrimonyLocations, patrimonyResponsibles, patrimonyMovements, productPriceStats, isLoading,
        addUser, updateUser, deleteUser, updateUserPassword,
        addProduct, updateProduct, deleteProduct,
        addSector, updateSector, deleteSector,
        addOrder, updateOrderStatus, updateOrderEffectiveDate, updateOrderItems, deleteOrder,
        addSupplier, updateSupplier, deleteSupplier,
        addCategory, updateCategory, deleteCategory,
        addProductEntry, updateProductEntry, deleteProductEntry,
        addPatrimony, updatePatrimony, deletePatrimony,
        addPatrimonySector, updatePatrimonySector, deletePatrimonySector,
        addPatrimonyLocation, updatePatrimonyLocation, deletePatrimonyLocation,
        addPatrimonyResponsible, updatePatrimonyResponsible, deletePatrimonyResponsible,
        addPatrimonyMovement, updatePatrimonyMovement, deletePatrimonyMovement,
        exportData, importData, importPatrimoniesCSV,
    } as UseDataReturnType;
};
