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
    /** Setores de patrimônio sob responsabilidade do usuário ("Meus bens") */
    patrimonySectors?: string[];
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
    /** Estoque ideal: quanto se quer ter depois da compra; vazio = calcula pelo consumo */
    idealStock?: number | null;
    /** Foto do produto (600×600) e miniatura (200×200) */
    photo?: { url?: string; thumbUrl?: string; source?: string; credit?: string; sizeKB?: number; updatedAt?: string };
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
    /** Onde o item fica guardado (id do armário/prateleira) */
    storageLocation?: string | null;
    /** Como o material é chamado no dia a dia (ex.: "pano de chão" para "saco alvejado"); entram na busca */
    aliases?: string[];
    /** Detalhes para quem pede: marca, tamanho, cor, para que serve */
    details?: string;
}

/** Armário, prateleira, gaveta... do almoxarifado. O QR Code da etiqueta aponta para ele. */
export interface StorageLocation {
    id: string;
    name: string;
    kind: 'Armário' | 'Prateleira' | 'Gaveta' | 'Estante' | 'Caixa' | 'Outro';
    note?: string;
    itemCount?: number;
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
    address?: string;      // endereço em uma linha (vem do XML ou do CNPJ) — usado no roteiro de compras
    latitude?: number | null;
    longitude?: number | null;
    isActive?: boolean;
}

export enum OrderStatus {
    Pending = 'Pendente',
    Authorized = 'Autorizado',
    Denied = 'Negado',
    Cancelled = 'Cancelado',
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
    /** Onde o item foi guardado ao dar entrada */
    storageLocationId?: string;
    /** 'consumo' = "uso e consumo": compra que entra e já sai (só controle, não altera o saldo) */
    destino?: 'estoque' | 'consumo';
    /** Validade do que chegou (opcional) */
    expiryDate?: string;
}

/** Quem consumiu os itens de "uso e consumo" de uma entrada */
export interface ConsumoDireto {
    sectorId: string;
    responsavel?: string;
    motivo?: string;
    /** data do consumo (AAAA-MM-DD); vazio = data da entrada */
    data?: string;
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
    /** Preenchido quando algum item é de "uso e consumo" (sectorId vem populado na leitura) */
    consumo?: { sectorId: any; responsavel?: string; motivo?: string; data?: string };
    /** Compra rápida: lançada já com baixa para um setor (nota e fornecedor opcionais) */
    compraRapida?: boolean;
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
    warrantyUntil?: string | Date | null;
    notes?: string;
    photo?: { url?: string; thumbUrl?: string };
    lastCheckedAt?: string | Date;
    labelPrintedAt?: string | Date;
    isActive?: boolean;
    createdAt?: string;
    updatedAt?: string;
}

export interface PatrimonyMovement {
    id: string;
    patrimonyId: string | Patrimony;
    originSector: string | PatrimonySector;
    destinationSector: string | PatrimonySector;
    originLocation?: string | PatrimonyLocation;
    destinationLocation?: string | PatrimonyLocation;
    quantity: number;
    requestedBy: string | User;
    authorizedBy?: string | User;
    status: MovementStatus;
    reason?: string;
    authorizedAt?: string | Date;
    createdAt: string | Date;
}
