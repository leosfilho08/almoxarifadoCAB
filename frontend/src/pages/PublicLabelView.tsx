
import React, { useState, useEffect } from 'react';

import { getPublicLabel } from '../lib/api';

interface LabelData {
    product: {
        id: string;
        name: string;
        description: string;
        details?: string;
        aliases?: string[];
        categoryName: string;
        price: number;
        unit: string;
        fractionUnit?: string;
        unitsPerPack?: number;
        quantity?: number;
        looseQuantity?: number;
        totalInFractions?: number;
        inStock?: boolean;
        photoUrl?: string;
        storageLocation?: { id: string; name: string; kind: string } | null;
    };
    order: {
        id: string;
        sectorName: string;
        status: string;
        createdAt: string;
        quantityInOrder: number | null;
        unitTypeInOrder?: 'pack' | 'fraction' | null;
        comments: string | null;
    } | null;
}

const PublicLabelView: React.FC = () => {
    const [data, setData] = useState<LabelData | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const fetchData = async () => {
            try {
                // Parse URL: /public/label/:productId?orderId=xxx
                const pathParts = window.location.pathname.split('/');
                const labelIndex = pathParts.indexOf('label');
                const productId = labelIndex >= 0 ? pathParts[labelIndex + 1] : null;
                const params = new URLSearchParams(window.location.search);
                const orderId = params.get('orderId');

                if (!productId) {
                    setError('ID do produto não encontrado na URL.');
                    setIsLoading(false);
                    return;
                }

                const result = await getPublicLabel(productId, orderId);
                setData(result);
            } catch (err: any) {
                setError(err.message || 'Erro desconhecido ao buscar dados.');
            } finally {
                setIsLoading(false);
            }
        };

        fetchData();
    }, []);

    const handlePrint = () => {
        window.print();
    };

    if (isLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-ink-900 to-ink-800">
                <div className="flex flex-col items-center space-y-4">
                    <div className="w-12 h-12 border-4 border-blue-400 border-t-transparent rounded-full animate-spin"></div>
                    <p className="text-[#cbd5e1] text-lg font-medium">Carregando informações...</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-red-950 to-ink-900 p-4">
                <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-8 max-w-md w-full text-center border border-red-500/20">
                    <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                        <svg className="w-8 h-8 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
                        </svg>
                    </div>
                    <h2 className="text-xl font-bold text-white mb-2">Erro ao carregar</h2>
                    <p className="text-red-200">{error}</p>
                </div>
            </div>
        );
    }

    if (!data) return null;

    const { product, order } = data;

    return (
        <div className="min-h-screen bg-gradient-to-br from-ink-900 via-ink-800 to-ink-900">
            {/* Header Bar */}
            <div className="bg-white/5 backdrop-blur-sm border-b border-white/10 px-4 py-3">
                <div className="max-w-2xl mx-auto flex justify-between items-center">
                    <div className="flex items-center space-x-2">
                        <svg className="w-6 h-6 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
                        </svg>
                        <span className="text-white font-bold text-sm tracking-wide">GAP - Almoxarifado e Patrimônio</span>
                    </div>
                    <button 
                        onClick={handlePrint}
                        className="flex items-center space-x-2 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg text-sm font-semibold transition-colors print:hidden"
                    >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                        </svg>
                        <span>Imprimir / PDF</span>
                    </button>
                </div>
            </div>

            <div className="max-w-2xl mx-auto p-4 space-y-4 pb-8">
                {/* Product Card */}
                <div className="bg-white/10 backdrop-blur-lg rounded-2xl overflow-hidden border border-white/10 shadow-2xl">
                    <div className="bg-gradient-to-r from-blue-600 to-blue-500 px-6 py-4">
                        <p className="text-blue-100 text-xs font-semibold uppercase tracking-widest">Material</p>
                        <h1 className="text-2xl font-extrabold text-white tracking-tight mt-1">{product.name}</h1>
                    </div>
                    <div className="p-6 space-y-4">
                        {product.description && (
                            <div>
                                <span className="text-[#94a3b8] text-xs font-semibold uppercase tracking-wider">Descrição</span>
                                <p className="text-white mt-1">{product.description}</p>
                            </div>
                        )}
                        {product.details && (
                            <div>
                                <span className="text-[#94a3b8] text-xs font-semibold uppercase tracking-wider">Detalhes</span>
                                <p className="text-white mt-1 whitespace-pre-line">{product.details}</p>
                            </div>
                        )}
                        {product.aliases && product.aliases.length > 0 && (
                            <div>
                                <span className="text-[#94a3b8] text-xs font-semibold uppercase tracking-wider">Também chamado de</span>
                                <p className="text-white mt-1">{product.aliases.join(' · ')}</p>
                            </div>
                        )}
                        {product.photoUrl && (
                            <div className="overflow-hidden rounded-xl border border-white/10 bg-white">
                                <img src={product.photoUrl} alt={product.name} className="mx-auto h-56 w-full object-contain" />
                            </div>
                        )}
                        {product.storageLocation && (
                            <a href={`/public/local/${product.storageLocation.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-blue-400/30 bg-blue-500/10 p-4 transition hover:bg-blue-500/20" data-testid="guardado-em">
                                <span><span className="block text-xs font-semibold uppercase tracking-wider text-blue-300">Guardado em</span><span className="mt-1 block text-xl font-extrabold text-white">{product.storageLocation.name}</span></span>
                                <span className="text-xs font-bold text-blue-200">ver tudo que há aqui →</span>
                            </a>
                        )}
                        {/* Saldo em estoque — a etiqueta de prateleira é lida na frente do material */}
                        {product.quantity !== undefined && (
                            <div className={`rounded-xl p-4 border ${product.inStock ? 'bg-emerald-500/10 border-emerald-500/20' : 'bg-rose-500/10 border-rose-500/20'}`}>
                                <span className={`text-xs font-semibold uppercase tracking-wider ${product.inStock ? 'text-emerald-300' : 'text-rose-300'}`}>Em estoque agora</span>
                                {product.inStock ? (
                                    <>
                                        <p className="mt-1 text-3xl font-extrabold text-emerald-400">
                                            {product.quantity} <span className="text-base font-bold">{product.unit}</span>
                                            {product.looseQuantity ? <span className="text-xl"> + {product.looseQuantity} <span className="text-sm">{product.fractionUnit}</span></span> : null}
                                        </p>
                                        {product.fractionUnit && (product.unitsPerPack || 1) > 1 && (
                                            <p className="text-xs text-emerald-200/80">
                                                equivale a {product.totalInFractions} {product.fractionUnit} · 1 {product.unit} = {product.unitsPerPack} {product.fractionUnit}
                                            </p>
                                        )}
                                    </>
                                ) : (
                                    <p className="mt-1 text-2xl font-extrabold text-rose-400">Sem estoque</p>
                                )}
                                <p className="mt-2 text-[11px] text-white/50">Saldo do sistema no momento da leitura. Divergência? Avise o almoxarifado.</p>
                            </div>
                        )}
                        <div className="grid grid-cols-2 gap-4">
                            <div className="bg-white/5 rounded-xl p-4 border border-white/5">
                                <span className="text-[#94a3b8] text-xs font-semibold uppercase tracking-wider">Categoria</span>
                                <p className="text-white font-bold mt-1">{product.categoryName}</p>
                            </div>
                            <div className="bg-white/5 rounded-xl p-4 border border-white/5">
                                <span className="text-[#94a3b8] text-xs font-semibold uppercase tracking-wider">Unidade</span>
                                <p className="text-white font-bold mt-1">{product.unit || 'N/A'}</p>
                            </div>
                        </div>
                        {product.price != null && (
                             <div className="bg-emerald-500/10 rounded-xl p-4 border border-emerald-500/20">
                                <span className="text-emerald-300 text-xs font-semibold uppercase tracking-wider">Preço Unitário</span>
                                <p className="text-emerald-400 text-2xl font-extrabold mt-1">
                                    {product.price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                </p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Order Card */}
                {order && (
                    <div className="bg-white/10 backdrop-blur-lg rounded-2xl overflow-hidden border border-white/10 shadow-2xl">
                        <div className="bg-gradient-to-r from-amber-600 to-orange-500 px-6 py-4">
                            <p className="text-amber-100 text-xs font-semibold uppercase tracking-widest">Pedido Vinculado</p>
                            <h2 className="text-xl font-extrabold text-white tracking-tight mt-1">
                                Pedido #{order.id.slice(-5).toUpperCase()}
                            </h2>
                        </div>
                        <div className="p-6 space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="bg-white/5 rounded-xl p-4 border border-white/5">
                                    <span className="text-[#94a3b8] text-xs font-semibold uppercase tracking-wider">Setor</span>
                                    <p className="text-white font-bold mt-1">{order.sectorName}</p>
                                </div>
                                <div className="bg-white/5 rounded-xl p-4 border border-white/5">
                                    <span className="text-[#94a3b8] text-xs font-semibold uppercase tracking-wider">Status</span>
                                    <p className="text-white font-bold mt-1">
                                        <span className={`inline-flex items-center text-sm px-2.5 py-0.5 rounded-full font-semibold ${
                                            order.status === 'Autorizado' ? 'bg-green-500/20 text-green-300' :
                                            order.status === 'Pendente' ? 'bg-yellow-500/20 text-yellow-300' :
                                            'bg-red-500/20 text-red-300'
                                        }`}>
                                            {order.status}
                                        </span>
                                    </p>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="bg-white/5 rounded-xl p-4 border border-white/5">
                                    <span className="text-[#94a3b8] text-xs font-semibold uppercase tracking-wider">Data do Pedido</span>
                                    <p className="text-white font-bold mt-1">{new Date(order.createdAt).toLocaleDateString('pt-BR')}</p>
                                </div>
                                {order.quantityInOrder != null && (
                                    <div className="bg-blue-500/10 rounded-xl p-4 border border-blue-500/20">
                                        <span className="text-blue-300 text-xs font-semibold uppercase tracking-wider">Qtd. no Pedido</span>
                                        <p className="text-blue-300 text-2xl font-extrabold mt-1">{order.quantityInOrder} <span className="text-sm">{order.unitTypeInOrder === 'fraction' ? product.fractionUnit : product.unit}</span></p>
                                    </div>
                                )}
                            </div>
                            {order.comments && (
                                <div className="bg-white/5 rounded-xl p-4 border border-white/5">
                                    <span className="text-[#94a3b8] text-xs font-semibold uppercase tracking-wider">Comentários</span>
                                    <p className="text-[#e2e8f0] mt-1">{order.comments}</p>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* Footer */}
                <div className="text-center pt-4 print:hidden">
                    <p className="text-[#64748b] text-xs">
                       Gerado pelo GAP - Gestão de Almoxarifado e Patrimônio
                    </p>
                </div>
            </div>

            {/* Print Styles */}
            <style>{`
                @media print {
                    body { background: white !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                    .print\\:hidden { display: none !important; }
                }
            `}</style>
        </div>
    );
};

export default PublicLabelView;
