const Role = {
    Admin: 'Admin',
    Operator: 'Operador',
};

const INITIAL_USERS = [
  { name: 'Administrador', username: 'admin', password: 'admin', role: Role.Admin },
  { name: 'Operador Padrão', username: 'operador', password: '123', role: Role.Operator },
];

const INITIAL_CATEGORIES = [
    { name: 'Material de Escritório' },
    { name: 'Limpeza' },
    { name: 'Copa e Cozinha' },
    { name: 'Informática' },
];

const INITIAL_PRODUCTS = [
  { name: 'Caneta Esferográfica Azul', description: 'Caixa com 50 unidades', category: 'Material de Escritório', quantity: 100, unit: 'Caixa', price: 35.50 },
  { name: 'Papel Sulfite A4', description: 'Resma com 500 folhas, 75g/m²', category: 'Material de Escritório', quantity: 50, unit: 'Resma', price: 22.00 },
  { name: 'Detergente Neutro', description: 'Garrafa de 500ml', category: 'Limpeza', quantity: 30, unit: 'Unidade', price: 2.75 },
  { name: 'Café em Pó', description: 'Pacote de 500g, torra média', category: 'Copa e Cozinha', quantity: 20, unit: 'Pacote', price: 14.80 },
  { name: 'Mouse Óptico USB', description: 'Mouse com fio, 3 botões', category: 'Informática', quantity: 15, unit: 'Unidade', price: 32.00 },
];

const INITIAL_SECTORS = [
  { name: 'Administrativo' },
  { name: 'Financeiro' },
  { name: 'Recursos Humanos' },
  { name: 'Tecnologia da Informação' },
  { name: 'Marketing' },
];

const INITIAL_SUPPLIERS = [
  { name: 'Papelaria Central Ltda', cnpj: '11.222.333/0001-44', contactPerson: 'Carlos Silva', phone: '(11) 98765-4321', email: 'contato@papelariacentral.com' },
  { name: 'Distribuidora Limpa Tudo', cnpj: '44.555.666/0001-77', contactPerson: 'Ana Pereira', phone: '(21) 91234-5678', email: 'vendas@limpatudo.com' },
];

module.exports = {
    INITIAL_USERS,
    INITIAL_CATEGORIES,
    INITIAL_PRODUCTS,
    INITIAL_SECTORS,
    INITIAL_SUPPLIERS
};
