export enum Role {
    Admin = 'Admin',
    Operator = 'Operador',
}

export interface User {
    /** Permissões efetivas do papel (vêm do login) */
    permissions?: string[];
    /** Senha padrão/fraca: a interface obriga a troca antes de continuar */
    mustChangePassword?: boolean;
    id: string;
    name: string;
    username: string;
    password?: string;
    role: Role;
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
    /** Ponto de reposição (na unidade de estoque); vazio = limite geral */
    reorderPoint?: number | null;
    /** Foto do produto (600×600) e miniatura (200×200) */
    photo?: { url?: string; thumbUrl?: string; source?: string; sizeKB?: number; updatedAt?: string };
    /** Reservado para pedidos autorizados não retirados (unidades básicas) */
    reservedUnits?: number;
    /** Código de barras (EAN/GTIN) — permite lançar com leitor */
    barcode?: string;
    /** Retirada fracionada: unidade menor (ex.: "Folha") */
    fractionUnit?: string;
    /** Quantas frações há em 1 unidade de estoque (ex.: 50 folhas por pacote) */
    unitsPerPack?: number;
    /** Frações avulsas de embalagens já abertas */
    looseQuantity?: number;
}

export interface Sector {
    id: string;
    name:string;
}

export interface Supplier {
    id: string;
    name: string;          // razão social
    tradeName?: string;    // nome fantasia
    cnpj?: string;
    contactPerson: string;
    phone: string;
    email: string;
    isActive?: boolean;
}

export enum OrderStatus {
    Pending = 'Pendente',
    Authorized = 'Autorizado',
    Denied = 'Negado',
}

export type UnitType = 'pack' | 'fraction';

export interface OrderItem {
    productId: string;
    quantity: number;
    unitType?: UnitType;
}

export interface Order {
    id: string;
    /** Número sequencial (1, 2, 3...) — fácil de falar no balcão. Pedidos muito antigos podem não ter. */
    number?: number;
    sectorId: Sector; // Será populado pelo backend
    items: {
        productId: Product; // Será populado pelo backend
        quantity: number;
        unitType?: UnitType;
    }[];
    status: OrderStatus;
    comments?: string;
    createdBy: User; // Será populado pelo backend
    createdAt: Date;
    authorizedAt?: Date;
    authorizedBy?: User;
    deniedAt?: Date;
    deniedBy?: User;
    itemsUpdatedAt?: Date;
    returns?: OrderReturn[];
    // Entrega e recebimento (sem papel)
    deliveredAt?: Date;
    deliveredBy?: User;
    receiptToken?: string;
    receipt?: { confirmedAt: Date; confirmedByName: string; method: 'qr' | 'assinatura' | 'balcao'; signature?: string };
    origin?: 'sistema' | 'qr';
    stockMode?: 'reserva' | 'baixa_na_aprovacao';
    stockReleasedAt?: Date;
    requesterName?: string;
    requesterContact?: string;
}

/** Devolução de itens de um pedido autorizado (volta ao estoque). */
export interface OrderReturn {
    id: string;
    items: { productId: Product; quantity: number; unitType?: UnitType }[];
    reason?: string;
    returnedAt: Date;
    registeredBy?: User;
}

export interface Category {
    id: string;
    name: string;
}

export enum ProductMovementType {
    Entry = 'entrada',
    Exit = 'saida',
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
    /** 'fraction' = comprado na unidade menor (ex.: gramas de um produto cuja unidade é Quilo) */
    unitType?: UnitType;
}

export interface ProductEntry {
    id: string;
    invoiceNumber: string;
    supplierId: Supplier; // Será populado
    issueDate: Date;
    items: ProductEntryItem[];
    notes?: string;
    discount?: number;
    totalValue?: number;
    documentType?: 'NF-e' | 'NFC-e' | 'Cupom' | 'Manual';
    accessKey?: string;
    createdAt: Date;
    registeredByUserId?: User; // Será populado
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
    classification?: string;
    invoiceNumber?: string;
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
