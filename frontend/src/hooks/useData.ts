import { pendenteDeEntrega } from '../lib/pendingDelivery';
import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import toast from 'react-hot-toast';
import type { Product, Sector, Order, Supplier, User, Category, ProductEntry, Patrimony, PatrimonySector, PatrimonyMovement, PatrimonyLocation, PatrimonyResponsible, OrderItem, StorageLocation } from '../types';
import { OrderStatus } from '../types';
import { PERMISSIONS, hasPermission } from '../lib/permissions';
import * as api from '../lib/api';
import { useAuth } from '../context/AuthContext';

/**
 * Camada de dados do sistema.
 *
 * Otimizações de performance (versão 3):
 *  - Carrega apenas as coleções que o perfil do usuário usa (operador não baixa patrimônio/usuários).
 *  - Após cada alteração, recarrega SOMENTE as coleções afetadas (antes recarregava as 12).
 *  - Sincronização em segundo plano a cada 60s apenas de pedidos/produtos e só com a aba visível.
 *  - Estatísticas de preço calculadas em uma única passada (antes: produtos × entradas × itens).
 *  - Objeto de retorno memorizado: telas não re-renderizam sem necessidade.
 */

type CollectionKey =
    | 'users' | 'products' | 'sectors' | 'orders' | 'suppliers' | 'categories' | 'productEntries'
    | 'patrimonies' | 'patrimonySectors' | 'patrimonyLocations' | 'patrimonyResponsibles' | 'patrimonyMovements' | 'storageLocations';

const ENDPOINTS: Record<CollectionKey, string> = {
    users: 'users',
    products: 'products?includeInactive=true',
    sectors: 'sectors',
    orders: 'orders',
    suppliers: 'suppliers',
    categories: 'categories',
    productEntries: 'productEntries',
    patrimonies: 'patrimony',
    patrimonySectors: 'patrimony-sectors',
    patrimonyLocations: 'patrimony-locations',
    patrimonyResponsibles: 'patrimony-responsibles',
    patrimonyMovements: 'patrimony-movements',
    storageLocations: 'storage-locations',
};

const ADMIN_KEYS = Object.keys(ENDPOINTS) as CollectionKey[];
// Coleções que a primeira tela precisa: só elas seguram a tela de "Carregando".
// As demais (patrimônio, notas, usuários...) chegam em segundo plano.
const CRITICAL_KEYS: CollectionKey[] = ['products', 'orders', 'sectors', 'categories'];

/**
 * Pedidos: na abertura e na sincronização vêm só os dos últimos RECENT_ORDER_DAYS dias
 * (mais todos os pendentes e os que tiveram entrega, devolução ou decisão no período).
 * O histórico completo é baixado sob demanda (Relatórios, Entradas, botão na tela de pedidos).
 */
export const RECENT_ORDER_DAYS = 120;
const recentSince = () => new Date(Date.now() - RECENT_ORDER_DAYS * 864e5);
const isRecentOrder = (o: Order, since: Date) => o.status === OrderStatus.Pending
    || pendenteDeEntrega(o)   // material reservado que ainda não saiu aparece mesmo que antigo
    || [o.createdAt, o.authorizedAt, o.deniedAt, o.itemsUpdatedAt, o.deliveredAt, o.stockReleasedAt, o.receipt?.confirmedAt, (o as any).cancelledAt, (o as any).reservationExpiredAt, ...(o.returns || []).map((r) => r.returnedAt)]
        .some((d) => d && new Date(d) >= since);
/** Junta a janela recente recém-baixada com o histórico antigo já em memória. */
const mergeOrders = (current: Order[], fresh: Order[], since: Date) => {
    const ids = new Set(fresh.map((o) => o.id));
    // Pedido recente que não veio na resposta foi excluído; os antigos ficam como estão
    const older = current.filter((o) => !ids.has(o.id) && !isRecentOrder(o, since));
    return [...fresh, ...older].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
};
const OPERATOR_KEYS: CollectionKey[] = ['products', 'sectors', 'orders', 'categories', 'suppliers', 'storageLocations'];
const PATRIMONY_KEYS: CollectionKey[] = ['patrimonies', 'patrimonySectors', 'patrimonyLocations', 'patrimonyResponsibles'];

export interface ProductPriceStats {
    averagePrice: number;
    lastPrice: number;
    priceChangePercentage: number;
    lastPurchaseDate: Date | null;
}

type DataState = {
    users: User[]; products: Product[]; sectors: Sector[]; orders: Order[]; suppliers: Supplier[]; categories: Category[];
    productEntries: ProductEntry[]; patrimonies: Patrimony[]; patrimonySectors: PatrimonySector[];
    patrimonyLocations: PatrimonyLocation[]; patrimonyResponsibles: PatrimonyResponsible[]; patrimonyMovements: PatrimonyMovement[];
    storageLocations: StorageLocation[];
};

const EMPTY: DataState = {
    users: [], products: [], sectors: [], orders: [], suppliers: [], categories: [], productEntries: [], patrimonies: [],
    patrimonySectors: [], patrimonyLocations: [], patrimonyResponsibles: [], patrimonyMovements: [], storageLocations: [],
};

const NESTED = ['sector', 'category', 'supplier', 'user', 'patrimonyId', 'originSector', 'destinationSector', 'requestedBy',
    'authorizedBy', 'originLocation', 'destinationLocation', 'location', 'responsible', 'sectorId', 'createdBy', 'supplierId', 'registeredByUserId'];

const normalizeItem = (item: any): any => {
    if (!item || typeof item !== 'object') return item;
    const n = item.id ? item : { ...item, id: item._id };
    for (const f of NESTED) {
        const v = n[f];
        if (v && typeof v === 'object' && !v.id && v._id) n[f] = { ...v, id: v._id };
    }
    if (Array.isArray(n.items)) {
        for (const i of n.items) {
            if (i.productId && typeof i.productId === 'object' && !i.productId.id && i.productId._id) i.productId = { ...i.productId, id: i.productId._id };
        }
    }
    return n;
};

export type UseDataReturnType = DataState & {
    productPriceStats: Map<string, ProductPriceStats>;
    settings: api.GeneralSettings;
    updateSettings: (patch: Partial<api.GeneralSettings>) => Promise<void>;
    /** As coleções já chegaram? (as não essenciais carregam em segundo plano) */
    isReady: (keys: CollectionKey[]) => boolean;
    /** true quando o histórico completo de pedidos está em memória (e não só os recentes) */
    ordersComplete: boolean;
    /** Resolve true quando o histórico completo está carregado */
    loadAllOrders: () => Promise<boolean>;
    isLoading: boolean;
    lastSync: Date | null;
    refresh: (keys?: CollectionKey[]) => Promise<void>;
    addUser: (user: Omit<User, 'id'>) => Promise<void>;
    updateUser: (user: User) => Promise<void>;
    deleteUser: (userId: string) => Promise<void>;
    updateUserPassword: (userId: string, newPassword: string) => Promise<void>;
    addProduct: (product: any) => Promise<Product>;
    updateProduct: (product: any) => Promise<void>;
    deleteProduct: (productId: string) => Promise<void>;
    addSector: (sector: Omit<Sector, 'id'>) => Promise<void>;
    updateSector: (sector: Sector) => Promise<void>;
    deleteSector: (sectorId: string) => Promise<void>;
    addOrder: (order: { sectorId: string; items: OrderItem[]; comments?: string }) => Promise<void>;
    updateOrderStatus: (orderId: string, status: OrderStatus, reason?: string) => Promise<void>;
    updateOrderItems: (orderId: string, items: OrderItem[], comments?: string) => Promise<void>;
    addOrderItems: (orderId: string, items: OrderItem[]) => Promise<void>;
    cancelOrder: (orderId: string, reason: string) => Promise<void>;
    addOrderReturn: (orderId: string, items: OrderItem[], reason: string) => Promise<void>;
    removeOrderReturn: (orderId: string, returnId: string) => Promise<void>;
    addSupplier: (supplier: Omit<Supplier, 'id'>) => Promise<Supplier>;
    updateSupplier: (supplier: Supplier) => Promise<void>;
    deleteSupplier: (supplierId: string) => Promise<void>;
    addCategory: (category: Omit<Category, 'id'>) => Promise<void>;
    updateCategory: (category: Category) => Promise<void>;
    deleteCategory: (categoryId: string) => Promise<void>;
    addProductEntry: (entry: any) => Promise<void>;
    updateProductEntry: (entry: any) => Promise<void>;
    deleteProductEntry: (entryId: string) => Promise<void>;
    finalizeProductEntryImport: (data: any) => Promise<any>;
    addPatrimony: (patrimony: any) => Promise<void>;
    updatePatrimony: (patrimony: any) => Promise<void>;
    deletePatrimony: (id: string) => Promise<void>;
    markPatrimonyLabelsPrinted: (ids: string[]) => Promise<void>;
    addPatrimonySector: (sector: Omit<PatrimonySector, 'id' | 'isActive'>) => Promise<void>;
    updatePatrimonySector: (sector: PatrimonySector) => Promise<void>;
    deletePatrimonySector: (id: string) => Promise<void>;
    /** Armários/prateleiras: criar já com os itens (productIds), editar a lista de itens e excluir. */
    addStorageLocation: (data: { name: string; kind?: string; note?: string; productIds?: string[] }) => Promise<StorageLocation & { vieramDeOutro?: number }>;
    updateStorageLocation: (data: { id: string; name: string; kind?: string; note?: string; productIds?: string[] }) => Promise<StorageLocation & { vieramDeOutro?: number }>;
    deleteStorageLocation: (id: string) => Promise<void>;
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
    importData: (jsonString: string) => Promise<void>;
    importPatrimoniesCSV: (file: File) => Promise<any>;
    restoreBackup: (files: File[], mode: 'merge' | 'replace') => Promise<any>;
    importPlanilha: (file?: File) => Promise<any>;
};

export type { CollectionKey };
const DEFAULT_SETTINGS: api.GeneralSettings = { lowStockDefault: 20 };

export const useData = (): UseDataReturnType => {
    const { user } = useAuth();
    const [state, setState] = useState<DataState>(EMPTY);
    const [settings, setSettings] = useState<api.GeneralSettings>(DEFAULT_SETTINGS);
    const [loadedKeys, setLoadedKeys] = useState<Set<CollectionKey>>(new Set());
    const [ordersComplete, setOrdersComplete] = useState(false);
    const ordersFull = useRef(false);
    const fullOrdersLoad = useRef<Promise<boolean> | null>(null);
    const session = useRef(0); // muda a cada login/logout: respostas atrasadas da sessão anterior são descartadas
    const [isLoading, setIsLoading] = useState(true);
    const [lastSync, setLastSync] = useState<Date | null>(null);
    const allowedKeys = useRef<CollectionKey[]>([]);
    const inFlight = useRef<Map<CollectionKey, Promise<void>>>(new Map());

    const loadKeys = useCallback(async (keys: CollectionKey[]) => {
        const allowed = keys.filter((k) => allowedKeys.current.includes(k));
        await Promise.all(allowed.map((key) => {
            // Evita requisições duplicadas simultâneas da mesma coleção
            const running = inFlight.current.get(key);
            if (running) return running;
            const since = recentSince();
            const endpoint = key === 'orders' ? `${ENDPOINTS.orders}?since=${encodeURIComponent(since.toISOString())}` : ENDPOINTS[key];
            const p = api.getCollection<any>(endpoint)
                .then((data) => {
                    let list = data.map(normalizeItem);
                    if (key === 'categories') list = list.sort((a: Category, b: Category) => a.name.localeCompare(b.name, 'pt-BR'));
                    setState((prev) => ({
                        ...prev,
                        [key]: key === 'orders' && ordersFull.current ? mergeOrders(prev.orders, list, since) : list,
                    }));
                })
                .catch((err) => console.error(`Falha ao carregar ${key}:`, err.message))
                .finally(() => {
                    inFlight.current.delete(key);
                    setLoadedKeys((prev) => (prev.has(key) ? prev : new Set(prev).add(key)));
                });
            inFlight.current.set(key, p);
            return p;
        }));
        setLastSync(new Date());
    }, []);

    const refresh = useCallback((keys?: CollectionKey[]) => loadKeys(keys || allowedKeys.current), [loadKeys]);

    /** Baixa o histórico completo de pedidos (uma vez por sessão; depois a sincronização só mescla os recentes). */
    const loadAllOrders = useCallback(() => {
        if (ordersFull.current) return Promise.resolve(true);
        if (!fullOrdersLoad.current) {
            const mySession = session.current;
            fullOrdersLoad.current = api.getCollection<any>(ENDPOINTS.orders)
                .then((data) => {
                    if (mySession !== session.current) return false;
                    ordersFull.current = true;
                    setState((prev) => ({ ...prev, orders: data.map(normalizeItem) }));
                    setOrdersComplete(true);
                    return true;
                })
                .catch((err) => { toast.error(`Não foi possível carregar o histórico de pedidos: ${err.message}`); return false; })
                .finally(() => { fullOrdersLoad.current = null; });
        }
        return fullOrdersLoad.current;
    }, []);

    // Carga inicial conforme o perfil
    useEffect(() => {
        setLoadedKeys(new Set());
        session.current += 1;
        ordersFull.current = false;
        setOrdersComplete(false);
        if (!user) {
            setState(EMPTY);
            allowedKeys.current = [];
            setIsLoading(false);
            return;
        }
        // Carrega só o que o perfil usa (aprovador não baixa patrimônio, por exemplo)
        const gestao = hasPermission(user as any, PERMISSIONS.PRODUCT_WRITE as any) || hasPermission(user as any, PERMISSIONS.PATRIMONY_WRITE as any) || hasPermission(user as any, PERMISSIONS.USER_MANAGE as any);
        allowedKeys.current = gestao
            ? ADMIN_KEYS
            : hasPermission(user as any, PERMISSIONS.ORDER_READ_ALL as any)
                ? ([...OPERATOR_KEYS, 'users'] as CollectionKey[])   // aprovador/auditor: pedidos de todos
                : OPERATOR_KEYS;
        setIsLoading(true);
        const critical = allowedKeys.current.filter((k) => CRITICAL_KEYS.includes(k));
        const loadSettings = api.getSettings().then((s) => setSettings({ ...DEFAULT_SETTINGS, ...s })).catch(() => { /* mantém o padrão */ });
        Promise.all([loadKeys(critical), loadSettings]).finally(() => setIsLoading(false));
        loadKeys(allowedKeys.current.filter((k) => !CRITICAL_KEYS.includes(k)));
    }, [user, loadKeys]);

    const isReady = useCallback((keys: CollectionKey[]) =>
        keys.every((k) => !allowedKeys.current.includes(k) || loadedKeys.has(k)), [loadedKeys]);

    // Sincronização leve em segundo plano (somente com a aba visível)
    useEffect(() => {
        if (!user) return;
        const tick = () => { if (document.visibilityState === 'visible') loadKeys(['orders', 'products']); };
        const id = window.setInterval(tick, 60000);
        let lastFocus = Date.now();
        const onFocus = () => {
            if (Date.now() - lastFocus > 30000) { lastFocus = Date.now(); loadKeys(['orders', 'products']); }
        };
        window.addEventListener('focus', onFocus);
        return () => { window.clearInterval(id); window.removeEventListener('focus', onFocus); };
    }, [user, loadKeys]);

    // Estatísticas de preço — passada única sobre as entradas
    const productPriceStats = useMemo(() => {
        const acc = new Map<string, { value: number; qty: number; last: Date | null }>();
        for (const entry of state.productEntries) {
            const date = new Date(entry.issueDate);
            for (const item of entry.items) {
                const pid = (item.productId as any)?.id;
                if (!pid) continue;
                const a = acc.get(pid) || { value: 0, qty: 0, last: null };
                a.value += item.price * item.quantity;
                a.qty += item.quantity;
                if (!a.last || date > a.last) a.last = date;
                acc.set(pid, a);
            }
        }
        const stats = new Map<string, ProductPriceStats>();
        for (const p of state.products) {
            const a = acc.get(p.id);
            if (!a) continue;
            const averagePrice = a.qty > 0 ? a.value / a.qty : 0;
            const lastPrice = p.price || 0;
            stats.set(p.id, {
                averagePrice, lastPrice, lastPurchaseDate: a.last,
                priceChangePercentage: averagePrice > 0 ? ((lastPrice - averagePrice) / averagePrice) * 100 : 0,
            });
        }
        return stats;
    }, [state.products, state.productEntries]);

    const actions = useMemo(() => {
        const mutate = async <T,>(call: () => Promise<T>, keys: CollectionKey[]): Promise<T> => {
            try {
                const result = await call();
                await loadKeys(keys);
                return result;
            } catch (error: any) {
                toast.error(error.message || 'Erro na operação');
                throw error;
            }
        };
        const v = <T,>(p: Promise<T>) => p.then(() => undefined);
        // Depois de restaurar um backup, o histórico em memória não vale mais
        const resetOrders = () => { ordersFull.current = false; setOrdersComplete(false); };

        return {
            refresh,
            updateSettings: async (patch: Partial<api.GeneralSettings>) => {
                try { setSettings({ ...DEFAULT_SETTINGS, ...(await api.updateSettings(patch)) }); } catch (error: any) {
                    toast.error(error.message || 'Erro ao salvar a configuração');
                    throw error;
                }
            },
            addUser: (u: any) => v(mutate(() => api.addDocument('users', u), ['users'])),
            updateUser: (u: any) => v(mutate(() => api.updateDocument('users', u), ['users'])),
            deleteUser: (id: string) => v(mutate(() => api.deleteDocument('users', id), ['users'])),
            updateUserPassword: (id: string, pwd: string) => v(mutate(() => api.updateUserPassword(id, pwd), [])),

            addProduct: (p: any) => mutate(() => api.addDocument<Product>('products', p), ['products']),
            updateProduct: (p: any) => v(mutate(() => api.updateDocument('products', p), ['products'])),
            deleteProduct: (id: string) => v(mutate(() => api.deleteDocument('products', id), ['products'])),

            addSector: (s: any) => v(mutate(() => api.addDocument('sectors', s), ['sectors'])),
            updateSector: (s: any) => v(mutate(() => api.updateDocument('sectors', s), ['sectors', 'orders'])),
            deleteSector: (id: string) => v(mutate(() => api.deleteDocument('sectors', id), ['sectors'])),

            addOrder: (o: any) => v(mutate(() => api.addDocument('orders', o), ['orders'])),
            updateOrderStatus: (id: string, status: OrderStatus, reason?: string) => v(mutate(() => api.updateOrderStatus(id, status, reason), ['orders', 'products'])),
            updateOrderItems: (id: string, items: OrderItem[], comments?: string) => v(mutate(() => api.updateOrderItems(id, items, comments), ['orders'])),
            addOrderItems: (id: string, items: OrderItem[]) => v(mutate(() => api.addOrderItems(id, items), ['orders'])),
            cancelOrder: (id: string, reason: string) => v(mutate(() => api.cancelOrder(id, reason), ['orders', 'products'])),
            addOrderReturn: (id: string, items: OrderItem[], reason: string) => v(mutate(() => api.addOrderReturn(id, items, reason), ['orders', 'products'])),
            removeOrderReturn: (id: string, returnId: string) => v(mutate(() => api.removeOrderReturn(id, returnId), ['orders', 'products'])),

            addSupplier: (s: any) => mutate(() => api.addDocument<Supplier>('suppliers', s), ['suppliers']).then((r: any) => ({ ...r, id: r?.id || r?._id })),
            updateSupplier: (s: any) => v(mutate(() => api.updateDocument('suppliers', s), ['suppliers', 'productEntries'])),
            deleteSupplier: (id: string) => v(mutate(() => api.deleteDocument('suppliers', id), ['suppliers'])),

            addCategory: (c: any) => v(mutate(() => api.addDocument('categories', c), ['categories'])),
            updateCategory: (c: any) => v(mutate(() => api.updateDocument('categories', c), ['categories', 'products'])),
            deleteCategory: (id: string) => v(mutate(() => api.deleteCategory(id), ['categories'])),

            addProductEntry: (e: any) => v(mutate(() => api.addProductEntry(e), ['productEntries', 'products'])),
            updateProductEntry: (e: any) => v(mutate(() => api.updateDocument('productEntries', e), ['productEntries', 'products'])),
            deleteProductEntry: (id: string) => v(mutate(() => api.deleteDocument('productEntries', id), ['productEntries', 'products'])),
            finalizeProductEntryImport: (d: any) => mutate(() => api.finalizeProductEntryImport(d), ['productEntries', 'products', 'suppliers']),

            addPatrimony: (p: any) => v(mutate(() => api.addDocument('patrimony', p), ['patrimonies'])),
            updatePatrimony: (p: any) => v(mutate(() => api.updateDocument('patrimony', p), ['patrimonies'])),
            deletePatrimony: (id: string) => v(mutate(() => api.deleteDocument('patrimony', id), ['patrimonies'])),
            markPatrimonyLabelsPrinted: (ids: string[]) => v(mutate(() => api.markPatrimonyLabelsPrinted(ids), ['patrimonies'])),

            addPatrimonySector: (s: any) => v(mutate(() => api.addDocument('patrimony-sectors', s), ['patrimonySectors'])),
            updatePatrimonySector: (s: any) => v(mutate(() => api.updateDocument('patrimony-sectors', s), ['patrimonySectors', 'patrimonies'])),
            deletePatrimonySector: (id: string) => v(mutate(() => api.deleteDocument('patrimony-sectors', id), ['patrimonySectors'])),
            addStorageLocation: (d: any) => mutate(() => api.addDocument('storage-locations', d), ['storageLocations', 'products']).then((r: any) => ({ ...r, id: r?.id || r?._id })),
            updateStorageLocation: (d: any) => mutate(() => api.updateDocument('storage-locations', d), ['storageLocations', 'products']).then((r: any) => ({ ...r, id: r?.id || r?._id })),
            deleteStorageLocation: (id: string) => v(mutate(() => api.deleteDocument('storage-locations', id), ['storageLocations', 'products'])),
            addPatrimonyLocation: (l: any) => v(mutate(() => api.addDocument('patrimony-locations', l), ['patrimonyLocations'])),
            updatePatrimonyLocation: (l: any) => v(mutate(() => api.updateDocument('patrimony-locations', l), ['patrimonyLocations', 'patrimonies'])),
            deletePatrimonyLocation: (id: string) => v(mutate(() => api.deleteDocument('patrimony-locations', id), ['patrimonyLocations'])),
            addPatrimonyResponsible: (r: any) => v(mutate(() => api.addDocument('patrimony-responsibles', r), ['patrimonyResponsibles'])),
            updatePatrimonyResponsible: (r: any) => v(mutate(() => api.updateDocument('patrimony-responsibles', r), ['patrimonyResponsibles', 'patrimonies'])),
            deletePatrimonyResponsible: (id: string) => v(mutate(() => api.deleteDocument('patrimony-responsibles', id), ['patrimonyResponsibles'])),
            addPatrimonyMovement: (m: any) => v(mutate(() => api.addDocument('patrimony-movements', m), ['patrimonyMovements', 'patrimonies'])),
            updatePatrimonyMovement: (id: string, status: string) => v(mutate(() => api.updateDocument('patrimony-movements', { id, status } as any), ['patrimonyMovements', 'patrimonies'])),
            deletePatrimonyMovement: (id: string) => v(mutate(() => api.deleteDocument('patrimony-movements', id), ['patrimonyMovements'])),

            exportData: async () => {
                try { await api.downloadBackup(); } catch (e: any) { toast.error(e.message); }
            },
            importData: (json: string) => { resetOrders(); return v(mutate(() => api.performImport(JSON.parse(json)), ADMIN_KEYS)); },
            importPatrimoniesCSV: (file: File) => mutate(() => api.importPatrimoniesCSV(file), PATRIMONY_KEYS),
            restoreBackup: (files: File[], mode: 'merge' | 'replace') => { resetOrders(); return mutate(() => api.restoreBackup(files, mode), ADMIN_KEYS); },
            importPlanilha: (file?: File) => mutate(() => api.importPlanilha(file), PATRIMONY_KEYS),
        };
    }, [loadKeys, refresh]);

    return useMemo(() => ({ ...state, productPriceStats, settings, isReady, ordersComplete, loadAllOrders, isLoading, lastSync, ...actions }),
        [state, productPriceStats, settings, isReady, ordersComplete, loadAllOrders, isLoading, lastSync, actions]) as UseDataReturnType;
};
