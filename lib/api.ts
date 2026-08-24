import type { User, OrderStatus, OrderItem, ImportResult, Sector, NotificationSettings, AuditLogResponse } from '../types';

// Permite apontar para um backend fixo em produção (ex: atrás de um domínio/proxy
// reverso); em desenvolvimento, mantém o fallback dinâmico baseado no host atual.
export const BASE_URL = import.meta.env.VITE_API_URL || `http://${window.location.hostname}:4000`;

// Função auxiliar para centralizar as chamadas fetch, tratamento de token e erros.
const apiFetch = async (endpoint: string, options: RequestInit = {}) => {
    const token = sessionStorage.getItem('sga-token');
    
    const headers = new Headers(options.headers);

    if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
        headers.set('Content-Type', 'application/json');
    }

    if (token) {
        headers.set('Authorization', `Bearer ${token}`);
    }

    const response = await fetch(`${BASE_URL}${endpoint}`, { ...options, headers });

    if (response.status === 204) {
        return null;
    }

    const responseData = await response.json().catch(() => {
        return { message: `Erro HTTP ${response.status}: A resposta do servidor não é um JSON válido.` };
    });

    if (!response.ok) {
        throw new Error(responseData.message || 'Ocorreu um erro na resposta da API.');
    }

    return responseData;
};

// --- Autenticação ---
export const login = (username: string, password: string): Promise<{ token: string; user: User }> => 
    apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
    });

export const getMe = (): Promise<User> => apiFetch('/auth/me');

// --- CRUD Genérico ---
export const getCollection = <T>(collectionName: string): Promise<T[]> => apiFetch(`/${collectionName}`);

// Relatório de consumo por setor precisa enxergar setores desativados que
// ainda têm pedidos antigos vinculados — diferente do contexto global, que
// só traz setores ativos para os dropdowns de cadastro.
export const getAllSectorsIncludingInactive = (): Promise<Sector[]> => apiFetch('/sectors?includeInactive=true');

export const addDocument = <T>(collectionName: string, data: Partial<T>): Promise<T> => 
    apiFetch(`/${collectionName}`, {
        method: 'POST',
        body: JSON.stringify(data),
    });

export const updateDocument = <T extends { id: string }>(collectionName: string, doc: Partial<T>): Promise<T> => 
    apiFetch(`/${collectionName}/${doc.id}`, {
        method: 'PUT',
        body: JSON.stringify(doc),
    });

export const deleteDocument = (collectionName: string, id: string): Promise<null> => 
    apiFetch(`/${collectionName}/${id}`, {
        method: 'DELETE',
    });

// --- Ações Específicas ---
export const updateUserPassword = (userId: string, newPassword: string): Promise<void> => 
    apiFetch(`/users/${userId}/password`, {
        method: 'PATCH',
        body: JSON.stringify({ password: newPassword }),
    });

export const updateOrderStatus = (orderId: string, status: OrderStatus, effectiveDate?: string): Promise<void> =>
    apiFetch(`/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, ...(effectiveDate ? { effectiveDate } : {}) }),
    });

// Corrige a data de referência de um pedido já autorizado (não altera estoque/itens).
export const updateOrderEffectiveDate = (orderId: string, effectiveDate: string): Promise<void> =>
    apiFetch(`/orders/${orderId}/effective-date`, {
        method: 'PATCH',
        body: JSON.stringify({ effectiveDate }),
    });

// FIX: Added a new API function to update the items of an existing order.
export const updateOrderItems = (orderId: string, items: OrderItem[]): Promise<void> => 
    apiFetch(`/orders/${orderId}/items`, {
        method: 'PUT',
        body: JSON.stringify({ items }),
    });

export const addProductEntry = (entry: any): Promise<any> => 
    apiFetch('/product-entries', {
        method: 'POST',
        body: JSON.stringify(entry),
    });

export const deleteCategory = (categoryId: string): Promise<null> => 
    apiFetch(`/categories/${categoryId}`, {
        method: 'DELETE',
    });

// --- Administração de Dados ---
export const performExport = (): Promise<any> => apiFetch('/admin/export');

export const performImport = (data: any): Promise<ImportResult> =>
    apiFetch('/admin/import', {
        method: 'POST',
        body: JSON.stringify(data),
    });

export const getNotificationSettings = (): Promise<NotificationSettings> => apiFetch('/admin/notification-settings');

export const updateNotificationSettings = (data: Pick<NotificationSettings, 'orderCreatedSubject' | 'orderCreatedBody'>): Promise<NotificationSettings> =>
    apiFetch('/admin/notification-settings', {
        method: 'PUT',
        body: JSON.stringify(data),
    });

export const sendTestEmail = (to?: string): Promise<{ message: string }> =>
    apiFetch('/admin/notification-settings/test-email', {
        method: 'POST',
        body: JSON.stringify({ to: to || undefined }),
    });

export interface AuditLogFilters {
    username?: string;
    action?: string;
    entity?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
}

export const getAuditLogs = (filters: AuditLogFilters = {}): Promise<AuditLogResponse> => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== '') params.set(key, String(value));
    });
    const query = params.toString();
    return apiFetch(`/admin/audit-logs${query ? `?${query}` : ''}`);
};

export const importPatrimoniesCSV = (file: File): Promise<any> => {
    const formData = new FormData();
    formData.append('file', file);
    return apiFetch('/patrimony/import', {
        method: 'POST',
        body: formData,
    });
};

export const parseProductEntryXML = (file: File): Promise<any> => {
    const formData = new FormData();
    formData.append('file', file);
    return apiFetch('/product-entries/parse-xml', {
        method: 'POST',
        body: formData,
    });
};

export const finalizeProductEntryImport = (data: any): Promise<any> => {
    return apiFetch('/product-entries/finalize-import', {
        method: 'POST',
        body: JSON.stringify(data),
    });
};