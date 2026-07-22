// ESTE ARQUIVO FOI RECONSTRUÍDO PARA SIMULAR UM BANCO DE DADOS EM MEMÓRIA.
// Ele gerencia os dados localmente e contém a lógica de negócios da aplicação.

import type { User, Product, Sector, Supplier, Order, Category, ProductMovement, ProductEntry } from '../types';
import { Role, OrderStatus, ProductMovementType } from '../types';
// FIX: Removed imports from `constants.ts` as the file is for UI constants only.
// Defined empty initial data here to resolve import errors.
const INITIAL_USERS: User[] = [];
const INITIAL_PRODUCTS: Product[] = [];
const INITIAL_SECTORS: Sector[] = [];
const INITIAL_SUPPLIERS: Supplier[] = [];
const INITIAL_CATEGORIES: Category[] = [];

// --- Estrutura de Dados em Memória ---
interface Database {
    users: User[];
    products: Product[];
    sectors: Sector[];
    suppliers: Supplier[];
    orders: Order[];
    categories: Category[];
    productMovements: ProductMovement[];
    productEntries: ProductEntry[];
}

let db: Database;

// --- Funções Auxiliares ---
const generateId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
const deepCopy = <T>(obj: T): T => JSON.parse(JSON.stringify(obj));

// --- Inicialização ---
export const initializeDb = () => {
    console.log("Initializing in-memory database...");
    db = {
        users: deepCopy(INITIAL_USERS),
        products: deepCopy(INITIAL_PRODUCTS),
        sectors: deepCopy(INITIAL_SECTORS),
        suppliers: deepCopy(INITIAL_SUPPLIERS),
        orders: [],
        categories: deepCopy(INITIAL_CATEGORIES),
        productMovements: [],
        productEntries: [],
    };
};

// --- API Genérica (CRUD) ---
export type CollectionName = 'users' | 'products' | 'sectors' | 'suppliers' | 'orders' | 'categories' | 'productMovements' | 'productEntries';

export const getCollection = <T>(collectionName: CollectionName): T[] => {
    if (!db) initializeDb();
    // FIX: The type of `db[collectionName]` is a wide union of all possible collection types.
    // A direct cast to a specific generic `T[]` is unsafe from the compiler's perspective.
    // Casting through `unknown` signals to TypeScript that we are confident in the type assertion.
    return deepCopy(db[collectionName]) as unknown as T[];
};

export const addDocument = <T extends { id?: string }>(collectionName: CollectionName, data: Omit<T, 'id'>): T => {
    if (!db) initializeDb();
    const newId = generateId(collectionName.slice(0, 4));
    const newDoc = { ...data, id: newId } as T;
    (db[collectionName] as any[]).push(deepCopy(newDoc));
    return newDoc;
};

export const updateDocument = <T extends { id: string }>(collectionName: CollectionName, data: T): T => {
    if (!db) initializeDb();
    // FIX: Corrected a type error where casting a union of array types to a specific generic array type `T[]` is not safe. Casting through `unknown` tells TypeScript to trust the developer's type assertion.
    const collection = db[collectionName] as unknown as T[];
    const index = collection.findIndex(doc => doc.id === data.id);
    if (index === -1) throw new Error("Documento não encontrado para atualização.");
    collection[index] = deepCopy(data);
    return data;
};

// FIX: Changed `const` to `let` to allow the function to be reassigned later for adding validation logic.
export let deleteDocument = (collectionName: CollectionName, id: string): void => {
    if (!db) initializeDb();
    const collection = db[collectionName] as { id: string }[];
    const initialLength = collection.length;
    db[collectionName] = collection.filter(doc => doc.id !== id) as any;
    if (db[collectionName].length === initialLength) {
        // Para consistência com APIs reais, não lançamos erro se o item não existir.
        console.warn(`Documento com ID ${id} não encontrado para exclusão em ${collectionName}.`);
    }
};

// --- API de Autenticação ---
export const login = (username: string, password: string): Promise<User | null> => {
    return new Promise((resolve, reject) => {
        setTimeout(() => { // Simula a latência da rede
            const user = db.users.find(u => u.username === username && u.password === password);
            if (user) {
                const userToStore = { ...user };
                delete userToStore.password;
                sessionStorage.setItem('sga-user', JSON.stringify(userToStore));
                resolve(userToStore);
            } else {
                reject(new Error("Nome de utilizador ou senha inválidos."));
            }
        }, 500);
    });
};

export const logout = (): void => {
    sessionStorage.removeItem('sga-user');
};

export const checkAuthStatus = (): User | null => {
    const userJson = sessionStorage.getItem('sga-user');
    return userJson ? JSON.parse(userJson) : null;
};

// --- API para Ações Específicas com Lógica de Negócios ---

export const updateUserPassword = (userId: string, newPassword: string): void => {
    const user = db.users.find(u => u.id === userId);
    if (!user) throw new Error("Usuário não encontrado.");
    user.password = newPassword;
};

export const updateOrderStatus = (orderId: string, newStatus: OrderStatus): void => {
    const order = db.orders.find(o => o.id === orderId);
    if (!order) throw new Error("Pedido não encontrado.");

    if (newStatus === OrderStatus.Authorized && order.status === OrderStatus.Pending) {
        for (const item of order.items) {
            // FIX: Access the `id` property of the populated `productId` object.
            const product = db.products.find(p => p.id === item.productId.id);
            if (!product || product.quantity < item.quantity) {
                throw new Error(`Estoque insuficiente para o produto: ${product?.name || 'desconhecido'}. Pedido: ${item.quantity}, Estoque: ${product?.quantity || 0}`);
            }
        }
        for (const item of order.items) {
            // FIX: Access the `id` property of the populated `productId` object.
            const product = db.products.find(p => p.id === item.productId.id)!;
            product.quantity -= item.quantity;
            addDocument<ProductMovement>('productMovements', {
                // FIX: Pass the `id` of the `productId` object.
                productId: item.productId.id,
                quantity: item.quantity,
                type: ProductMovementType.Exit,
                reason: `Saída para pedido #${order.id.slice(-6)}`,
                timestamp: new Date(),
            });
        }
    }
    order.status = newStatus;
};

export const addProductEntry = (entry: Omit<ProductEntry, 'id'>): void => {
    const newEntry = addDocument<ProductEntry>('productEntries', entry);
    for (const item of newEntry.items) {
        // FIX: Access the `id` property of the populated `productId` object.
        const product = db.products.find(p => p.id === item.productId.id);
        if (product) {
            product.quantity += item.quantity;
            product.price = item.price; // Atualiza o preço do produto para o preço da última entrada
            addDocument<ProductMovement>('productMovements', {
                // FIX: Pass the `id` of the `productId` object.
                productId: item.productId.id,
                quantity: item.quantity,
                type: ProductMovementType.Entry,
                reason: `Entrada da NF #${newEntry.invoiceNumber}`,
                timestamp: new Date(),
            });
        }
    }
};

export const deleteCategory = (categoryId: string): void => {
    // FIX: Compare the `name` of the populated `category` object.
    const isUsed = db.products.some(p => p.category?.name === db.categories.find(c => c.id === categoryId)?.name);
    if (isUsed) {
        throw new Error("Não é possível excluir a categoria, pois ela está sendo usada por um ou mais produtos.");
    }
    deleteDocument('categories', categoryId);
};

// Sobrescreve deleteDocument para adicionar validações
const originalDeleteDocument = deleteDocument;
deleteDocument = (collectionName: CollectionName, id: string): void => {
    if (collectionName === 'products') {
        // FIX: Access the `id` property of the populated `productId` object.
        const isUsedInOrders = db.orders.some(o => o.items.some(i => i.productId.id === id));
        if (isUsedInOrders) throw new Error("Não é possível excluir o produto, pois ele está associado a pedidos.");
    }
    if (collectionName === 'sectors') {
        // FIX: Access the `id` property of the populated `sectorId` object.
        const isUsed = db.orders.some(o => o.sectorId.id === id);
        if (isUsed) throw new Error("Não é possível excluir o setor, pois ele está associado a pedidos.");
    }
    if (collectionName === 'suppliers') {
         // FIX: Access the `id` property of the populated `supplierId` object.
         const isUsed = db.productEntries.some(e => e.supplierId.id === id);
        if (isUsed) throw new Error("Não é possível excluir o fornecedor, pois ele está associado a entradas de produtos.");
    }

    originalDeleteDocument(collectionName, id);
};

// --- API de Administração de Dados ---
export const performExport = (): Database => {
    return db;
};

export const performImport = (data: Database): void => {
    // Validação básica da estrutura do arquivo importado
    const requiredKeys: CollectionName[] = ['users', 'products', 'sectors', 'suppliers', 'orders', 'categories', 'productMovements', 'productEntries'];
    const hasAllKeys = requiredKeys.every(key => key in data && Array.isArray(data[key]));

    if (!hasAllKeys) {
        throw new Error("Arquivo de importação inválido ou corrompido. Estrutura de dados não corresponde à esperada.");
    }
    
    db = deepCopy(data);
};