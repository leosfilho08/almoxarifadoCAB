export enum Role {
    Admin = 'Admin',
    Operator = 'Operador',
}

export interface User {
    id: string;
    name: string;
    username: string;
    password?: string;
    role: Role;
    email?: string;
}

export interface NotificationSettings {
    id: string;
    orderCreatedSubject: string;
    orderCreatedBody: string;
    emailConfigured: boolean;
}

export interface Product {
    id: string;
    name: string;
    description: string;
    category?: Category; // Alterado de string para Category
    quantity: number;
    unit: string;
    price?: number;
    isActive?: boolean;
}

export interface Sector {
    id: string;
    name:string;
}

export interface Supplier {
    id: string;
    name: string;
    cnpj?: string;
    contactPerson: string;
    phone: string;
    email: string;
}

export enum OrderStatus {
    Pending = 'Pendente',
    Authorized = 'Autorizado',
    Denied = 'Negado',
}

export interface OrderItem {
    productId: string;
    quantity: number;
}

export interface Order {
    id: string;
    sectorId: Sector; // Será populado pelo backend
    items: {
        productId: Product; // Será populado pelo backend
        quantity: number;
    }[];
    status: OrderStatus;
    comments?: string;
    createdBy: User; // Será populado pelo backend
    createdAt: Date;
    authorizedAt?: Date;
}

export interface Category {
    id: string;
    name: string;
}

export enum ProductMovementType {
    Entry = 'entrada',
    Exit = 'saida',
    Return = 'devolucao',
}

export interface OrderReturnItem {
    productId: Product;
    quantity: number;
}

export interface OrderReturn {
    id: string;
    orderId: string | Order;
    items: OrderReturnItem[];
    reason: string;
    returnedBy: string | User;
    createdAt: Date;
}

// ProductMovement não é mais usado no frontend, mas mantido para referência.
export interface ProductMovement {
    id: string;
    productId: string;
    quantity: number;
    type: ProductMovementType;
    reason: string;
    timestamp: Date;
}

export interface ProductEntryItem {
    productId: Product; // Será populado
    quantity: number;
    price: number;
}

export interface ProductEntry {
    id: string;
    invoiceNumber: string;
    supplierId: Supplier; // Será populado
    issueDate: Date;
    items: ProductEntryItem[];
    notes?: string;
    discount?: number;
    freight?: number;
    totalValue?: number;
    createdAt: Date;
    registeredByUserId?: User; // Será populado
}

export interface ImportCollectionResult {
    collection: string;
    inserted: number;
    failed: number;
    errors: string[];
}

export interface ImportResult {
    message: string;
    results: ImportCollectionResult[];
    generatedPasswords?: { username: string; temporaryPassword: string }[];
    warning?: string;
}

export interface AuditLogEntry {
    id: string;
    userId?: string;
    username?: string;
    action: string;
    entity?: string;
    entityId?: string;
    details?: Record<string, any>;
    ip?: string;
    createdAt: string;
}

export interface AuditLogResponse {
    logs: AuditLogEntry[];
    total: number;
    page: number;
    limit: number;
}

export enum PatrimonyStatus {
    Active = 'Ativo',
    Inactive = 'Inativo',
    Maintenance = 'Manutenção',
    Discharged = 'Baixado',
}

export enum MovementStatus {
    Requested = 'Pendente',
    Authorized = 'Autorizado',
    Rejected = 'Negado',
    Cancelled = 'Cancelado',
}

export interface PatrimonySector {
    id: string;
    name: string;
    description?: string;
    isActive: boolean;
    responsibleManager?: string | PatrimonyResponsible;
    administrativeManager?: string;
    environmentPhoto?: string;
}

export interface PatrimonyLocation {
    id: string;
    name: string;
    description?: string;
    isActive: boolean;
}

export interface PatrimonyResponsible {
    id: string;
    name: string;
    email?: string;
    phone?: string;
    isActive: boolean;
}

export interface Patrimony {
    id: string;
    name: string;
    description: string;
    tagNumber: string;
    quantity: number;
    sector: string | PatrimonySector;
    location?: string | PatrimonyLocation;
    responsible?: string | PatrimonyResponsible;
    status: PatrimonyStatus;
    acquisitionDate: string | Date;
    value: number;
    notes?: string;
    isActive?: boolean;
    createdAt?: string;
    updatedAt?: string;
}

export interface PatrimonyMovement {
    id: string;
    patrimonyId: string | Patrimony;
    originSector: string | PatrimonySector;
    destinationSector: string | PatrimonySector;
    quantity: number;
    requestedBy: string | User;
    authorizedBy?: string | User;
    status: MovementStatus;
    reason?: string;
    authorizedAt?: string | Date;
    createdAt: string | Date;
}
