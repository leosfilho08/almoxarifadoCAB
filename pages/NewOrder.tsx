import React, { useState } from 'react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import type { OrderItem, Product } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { SearchableSelect } from '../components/ui/SearchableSelect';

interface NewOrderProps {
    setActiveView: (view: string) => void;
    cart: OrderItem[];
    setCart: React.Dispatch<React.SetStateAction<OrderItem[]>>;
    selectedSector: string;
    setSelectedSector: React.Dispatch<React.SetStateAction<string>>;
}

const SearchIcon = () => (
    <svg className="h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
    </svg>
);

const NewOrder: React.FC<NewOrderProps> = ({ setActiveView, cart, setCart, selectedSector, setSelectedSector }) => {
    const { user } = useAuth();
    const { products, sectors, addOrder } = useData();
    const [searchTerm, setSearchTerm] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [comments, setComments] = useState('');

    const filteredProducts = products.filter(p =>
        p.name.toLowerCase().includes(searchTerm.toLowerCase()) && p.quantity > 0 && (p as any).isActive !== false
    );

    const addToCart = (product: Product) => {
        setCart(prevCart => {
            const existingItem = prevCart.find(item => item.productId === product.id);
            if (existingItem) {
                return prevCart.map(item =>
                    item.productId === product.id ? { ...item, quantity: Math.min(product.quantity, item.quantity + 1) } : item
                );
            }
            return [...prevCart, { productId: product.id, quantity: 1 }];
        });
    };

    const updateQuantity = (productId: string, quantity: number) => {
        const product = products.find(p => p.id === productId);
        if (!product) return;
        const newQuantity = Math.max(0, Math.min(product.quantity, quantity));
        if (newQuantity === 0) {
            setCart(cart.filter(item => item.productId !== productId));
        } else {
            setCart(cart.map(item => item.productId === productId ? { ...item, quantity: newQuantity } : item));
        }
    };
    
    const incrementQuantity = (productId: string) => {
        const item = cart.find(i => i.productId === productId);
        if(item) updateQuantity(productId, item.quantity + 1);
    };

    const decrementQuantity = (productId: string) => {
        const item = cart.find(i => i.productId === productId);
        if(item) updateQuantity(productId, item.quantity - 1);
    };

    const getProductName = (productId: string) => products.find(p => p.id === productId)?.name || 'Produto não encontrado';

    const handleSubmitOrder = async () => {
        if (!selectedSector || cart.length === 0) {
            alert('Por favor, selecione um setor e adicione produtos ao pedido.');
            return;
        }
        setIsSubmitting(true);
        try {
            await addOrder({
                sectorId: selectedSector,
                items: cart,
                comments: comments.trim(),
            });
            alert('Pedido enviado com sucesso!');
            setCart([]);
            setSelectedSector('');
            setComments('');
            setActiveView('orders');
        } catch (error) {
            console.error("Failed to submit order:", error);
            alert('Ocorreu um erro ao enviar o pedido.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const cartItemIds = new Set(cart.map(item => item.productId));

    return (
        <div className="animate-fade-in">
            <div className="mb-8">
                <h1 className="text-[28px] font-semibold text-gray-900 tracking-tight">Novo Pedido</h1>
                <p className="text-[15px] text-gray-600 mt-1">Selecione os produtos e finalize a solicitação.</p>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2">
                    <Card>
                        <div className="p-5 border-b border-apple-separator/50">
                            <h2 className="text-[17px] font-semibold text-gray-900 mb-3">Selecione os Produtos</h2>
                            <Input placeholder="Buscar produto..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} icon={<SearchIcon />} />
                        </div>
                        <div className="p-5 max-h-[65vh] overflow-y-auto custom-scrollbar">
                            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                                {filteredProducts.map(product => (
                                    <div key={product.id} className="p-4 rounded-xl border border-apple-separator/50 hover:border-apple-blue/30 hover:shadow-sm transition-all group">
                                        <div className="text-center mb-3">
                                            <h3 className="font-medium text-[14px] text-gray-900 group-hover:text-apple-blue transition-colors">{product.name}</h3>
                                            <p className="text-[12px] text-gray-500 mt-1">Em estoque: {product.quantity}</p>
                                        </div>
                                        <Button 
                                            className={`w-full !py-2 text-[13px] ${cartItemIds.has(product.id) ? '!bg-apple-green hover:!bg-apple-green' : ''}`}
                                            onClick={() => addToCart(product)}
                                            disabled={cartItemIds.has(product.id)}
                                            variant={cartItemIds.has(product.id) ? 'success' : 'primary'}
                                        >
                                            {cartItemIds.has(product.id) ? '✓ Adicionado' : 'Adicionar'}
                                        </Button>
                                    </div>
                                ))}
                                 {filteredProducts.length === 0 && (
                                    <div className="col-span-full py-16 text-center">
                                        <p className="text-gray-500 text-[14px]">Nenhum produto encontrado.</p>
                                    </div>
                                 )}
                            </div>
                        </div>
                    </Card>
                </div>
                
                <div className="lg:col-span-1">
                    <Card className="sticky top-20">
                        <div className="p-5 border-b border-apple-separator/50 flex items-center justify-between">
                            <h2 className="text-[17px] font-semibold text-gray-900">Resumo</h2>
                            <span className="bg-apple-blue/10 text-apple-blue text-[12px] font-semibold px-2.5 py-1 rounded-md">{cart.length} itens</span>
                        </div>
                        <div className="p-5 space-y-5">
                            <SearchableSelect
                                label="Setor de Destino"
                                value={selectedSector}
                                onChange={setSelectedSector}
                                options={[...sectors].sort((a, b) => a.name.localeCompare(b.name)).map(sector => ({ value: sector.id, label: sector.name }))}
                                placeholder="Selecione um setor"
                                emptyText="Nenhum setor encontrado."
                            />
                            
                            <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar">
                                {cart.length > 0 ? (
                                    cart.map(item => (
                                        <div key={item.productId} className="flex justify-between items-center text-[13px] p-3 bg-gray-50 rounded-xl">
                                            <span className="flex-1 min-w-0 pr-3">
                                                <p className="text-gray-900 font-medium truncate">{getProductName(item.productId)}</p>
                                            </span>
                                            <div className="flex items-center gap-2">
                                                <div className="flex items-center gap-0.5 bg-white rounded-lg shadow-sm">
                                                    <button onClick={() => decrementQuantity(item.productId)} className="h-7 w-7 rounded-l-lg text-gray-600 hover:bg-apple-hover flex items-center justify-center font-medium transition-colors">−</button>
                                                    <span className="w-7 text-center font-semibold text-gray-900 text-[13px]">{item.quantity}</span>
                                                    <button onClick={() => incrementQuantity(item.productId)} className="h-7 w-7 rounded-r-lg text-gray-600 hover:bg-apple-hover flex items-center justify-center font-medium transition-colors">+</button>
                                                </div>
                                                <button onClick={() => updateQuantity(item.productId, 0)} className="p-1.5 text-gray-500 hover:text-apple-red hover:bg-apple-red/10 rounded-lg transition-all">
                                                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                                </button>
                                            </div>
                                        </div>
                                    ))
                                ) : (
                                    <div className="py-10 text-center">
                                        <p className="text-gray-500 text-[13px]">Carrinho vazio.</p>
                                    </div>
                                )}
                            </div>
                            
                            <div>
                                <label className="block text-[13px] font-medium text-gray-600 mb-1.5">Observações</label>
                                <textarea 
                                    className="w-full text-[14px] rounded-[10px] border-0 bg-gray-50 p-3 focus:outline-none focus:ring-2 focus:ring-apple-blue/40 focus:bg-white transition-all resize-none placeholder:text-gray-500"
                                    rows={2} 
                                    placeholder="Detalhes adicionais..." 
                                    value={comments} 
                                    onChange={e => setComments(e.target.value)}
                                />
                            </div>

                            <div className="pt-4 border-t border-apple-separator/50">
                                <div className="flex justify-between text-[15px] font-semibold text-gray-900 mb-4 p-3 bg-gray-50 rounded-xl">
                                    <span>Total de Itens:</span>
                                    <span>{cart.reduce((acc, item) => acc + item.quantity, 0)}</span>
                                </div>
                                <Button className="w-full !py-3 text-[15px]" onClick={handleSubmitOrder} disabled={cart.length === 0 || !selectedSector || isSubmitting}>
                                    {isSubmitting ? 'Enviando...' : 'Finalizar Pedido'}
                                </Button>
                            </div>
                        </div>
                    </Card>
                </div>
            </div>
        </div>
    );
};

export default NewOrder;