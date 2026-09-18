
import React, { useState, useMemo, useEffect } from 'react';
import { useData } from '../context/DataContext';
import type { Product, Patrimony } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { useQrDataUrl, qrDataUrl } from '../lib/qr';

const QRImg: React.FC<{ text: string }> = ({ text }) => {
    const src = useQrDataUrl(text, 120);
    return src ? <img src={src} alt="QR Code" className="my-1 mx-auto" width="40" height="40" /> : <div className="my-1 mx-auto h-10 w-10 bg-gray-100" />;
};

// --- Helper Icons ---
const SearchIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
    </svg>
);
const TrashIcon = () => (
     <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
    </svg>
);
const PrintIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
    </svg>
);

// --- Label Layout Configuration ---
const LABEL_LAYOUTS = {
  '3x7': { rows: 7, cols: 3, name: '3 colunas x 7 linhas (21 por pág.)' },
  '2x5': { rows: 5, cols: 2, name: '2 colunas x 5 linhas (10 por pág.)' },
  '4x10': { rows: 10, cols: 4, name: '4 colunas x 10 linhas (40 por pág.)' },
};
type LayoutKey = keyof typeof LABEL_LAYOUTS;

type LabelMode = 'product' | 'patrimony';

// --- Label Content Options ---
interface LabelOptions {
    showId: boolean;
    showCategory: boolean; // Utilizado para categoria (produto) ou Tombamento (patrimônio)
    showQRCode: boolean;
    showDescription: boolean;
    showPrice: boolean; // Utilizado para preço (produto) ou Valor (patrimônio)
    showSector: boolean;
    qrCodeUrl?: string; // Optional custom URL for the QR code
}

interface PrintableItem {
    id: string; // Internal ID for keys and QR fallback
    name: string;
    description: string;
    displayId?: string; // Sliced ID for Products, tagNumber for Patrimony
    categoryOrDetail?: string; // Category for Products, empty or sector for Patrimony
    priceOrValue?: number; // Price for Products, Value for Patrimony
    qrCodeParam?: string; // the string to append to URL
}

const mapProductToPrintable = (p: Product): PrintableItem => ({
    id: p.id,
    name: p.name,
    description: p.description,
    displayId: p.id.slice(-6).toUpperCase(),
    categoryOrDetail: p.category?.name || '',
    priceOrValue: p.price,
    qrCodeParam: p.id
});

const mapPatrimonyToPrintable = (p: Patrimony): PrintableItem => ({
    id: p.id,
    name: p.name,
    description: p.description,
    displayId: p.tagNumber || p.id.slice(-6).toUpperCase(),
    categoryOrDetail: `Data: ${p.acquisitionDate ? new Date(p.acquisitionDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : 'N/A'}`,
    priceOrValue: undefined, // The user requested explicitly: name, tagNumber, date, and description
    qrCodeParam: p.id
});


// --- Single Label Component for Preview ---
const Label: React.FC<{ item: PrintableItem; options: LabelOptions; sectorName?: string; mode: LabelMode }> = ({ item, options, sectorName, mode }) => {
    return (
        <div className="paper label-item flex flex-col justify-start items-center text-center break-words overflow-hidden border border-dashed border-gray-300">
            {options.showSector && sectorName && (
                <div className="w-full bg-black text-white font-bold truncate px-1" style={{ fontSize: '6pt', lineHeight: '1.2' }}>
                    {sectorName}
                </div>
            )}
            <div className="w-full p-1 flex-grow flex flex-col justify-between">
                {/* Top Section */}
                <div className="w-full">
                    <p className="font-bold text-black" style={{ fontSize: '8pt', lineHeight: '1.1' }}>{item.name}</p>
                    {options.showDescription && <p className="text-black truncate" style={{ fontSize: '6pt', lineHeight: '1.1', fontStyle: 'italic' }}>{item.description}</p>}
                </div>
                
                {/* Middle: QR Code */}
                {options.showQRCode && (
                    <QRImg text={options.qrCodeUrl || item.id} />
                )}

                {/* Bottom Section */}
                <div className="w-full text-black" style={{ fontSize: '6pt' }}>
                     <div className="flex justify-between items-center w-full">
                        {options.showId && <span>{mode === 'product' ? 'ID' : 'Tomb'}: {item.displayId}</span>}
                        {options.showCategory && <span className="font-semibold truncate max-w-[50%]">{item.categoryOrDetail}</span>}
                    </div>
                    {options.showPrice && item.priceOrValue !== undefined && (
                        <div className="font-bold text-black text-center w-full mt-1" style={{ fontSize: '7pt' }}>
                            {item.priceOrValue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};


// --- Main Labels Page Component ---
const Labels: React.FC = () => {
    const { products, patrimonies, sectors, patrimonySectors, orders } = useData();
    const [mode, setMode] = useState<LabelMode>('product');
    const [searchTerm, setSearchTerm] = useState('');
    const [itemsToPrint, setItemsToPrint] = useState<Map<string, number>>(new Map());
    const [layoutKey, setLayoutKey] = useState<LayoutKey>('3x7');
    const [selectedSectorId, setSelectedSectorId] = useState<string>('');
    const [selectedOrderId, setSelectedOrderId] = useState<string>('');
    
    const [labelOptions, setLabelOptions] = useState<LabelOptions>({
        showId: true,
        showCategory: true,
        showQRCode: true,
        showDescription: true,
        showPrice: true,
        showSector: true,
    });
    
    const layout = LABEL_LAYOUTS[layoutKey];
    const selectedSectorName = useMemo(() => {
        const targetSectors = mode === 'product' ? sectors : patrimonySectors;
        return targetSectors.find(s => s.id === selectedSectorId)?.name || '';
    }, [selectedSectorId, sectors, patrimonySectors, mode]);

    // Handle Mode Change - clear selection when switching
    useEffect(() => {
        setItemsToPrint(new Map());
        setSearchTerm('');
        setSelectedOrderId('');
    }, [mode]);

    const sourceData = useMemo(() => {
        return mode === 'product' ? products : patrimonies;
    }, [mode, products, patrimonies]);

    const filteredItems = useMemo(() => {
        return sourceData.filter(p => 
            p.name.toLowerCase().includes(searchTerm.toLowerCase()) &&
            !itemsToPrint.has(p.id)
        );
    }, [sourceData, searchTerm, itemsToPrint]);
    
    const selectedItemsForList = useMemo(() => {
        return Array.from(itemsToPrint.keys())
            .map(id => sourceData.find(p => p.id === id))
            .filter((p): p is any => !!p);
    }, [itemsToPrint, sourceData]);

    const printableItems = useMemo(() => {
        if (mode === 'product') {
            return selectedItemsForList.map(mapProductToPrintable);
        } else {
            return selectedItemsForList.map(mapPatrimonyToPrintable);
        }
    }, [selectedItemsForList, mode]);

    useEffect(() => {
        if (!selectedSectorId) {
            setLabelOptions(prev => ({ ...prev, showSector: false }));
        }
    }, [selectedSectorId]);

    // Auto-fill from Orders (Product mode only for now)
    useEffect(() => {
        if (mode === 'product' && selectedOrderId) {
            const order = orders.find(o => o.id === selectedOrderId);
            if (order) {
                const newItemsToPrint = new Map<string, number>();
                order.items.forEach(item => {
                    if (item.productId && typeof item.productId === 'object' && item.productId.id) {
                         newItemsToPrint.set(item.productId.id, item.quantity);
                    } else if (typeof item.productId === 'string') {
                         newItemsToPrint.set(item.productId, item.quantity);
                    }
                });
                setItemsToPrint(newItemsToPrint);
                
                if (order.sectorId) {
                    setSelectedSectorId(typeof order.sectorId === 'object' ? order.sectorId.id : order.sectorId);
                }
            }
        }
    }, [selectedOrderId, orders, mode]);

    const addItemToPrint = (id: string) => {
        setItemsToPrint(prev => new Map(prev).set(id, 1));
    };

    const removeItemToPrint = (id: string) => {
        setItemsToPrint(prev => {
            const newMap = new Map(prev);
            newMap.delete(id);
            return newMap;
        });
    };
    
    const updateItemQuantity = (id: string, quantity: number) => {
        const numQuantity = Math.max(0, quantity);
        setItemsToPrint(prev => new Map(prev).set(id, numQuantity));
    };
    
    const handleOptionChange = (option: keyof LabelOptions) => {
        setLabelOptions(prev => ({ ...prev, [option]: !prev[option] }));
    };

    const allLabelsToRender = useMemo(() => {
        const allLabels: PrintableItem[] = [];
        printableItems.forEach(item => {
            const quantity = itemsToPrint.get(item.id) || 0;
            for (let i = 0; i < quantity; i++) {
                allLabels.push(item);
            }
        });
        return allLabels;
    }, [itemsToPrint, printableItems]);

    const handlePrint = async () => {
        const labelsPerPage = layout.rows * layout.cols;
        if (allLabelsToRender.length === 0) {
            alert('Adicione itens e quantidades para gerar as etiquetas.');
            return;
        }

        // QR Codes gerados localmente (antes: 1 requisição à internet por etiqueta)
        const qrFor = (item: PrintableItem) => (mode === 'product' && selectedOrderId)
            ? `${window.location.origin}/public/label/${item.qrCodeParam}?orderId=${selectedOrderId}`
            : `${window.location.origin}/public/label/${item.qrCodeParam}`;
        const qrMap = new Map<string, string>();
        if (labelOptions.showQRCode) {
            const urls = Array.from(new Set(allLabelsToRender.map(qrFor)));
            const images = await Promise.all(urls.map((u) => qrDataUrl(u, 160)));
            urls.forEach((u, i) => qrMap.set(u, images[i]));
        }

        const numPages = Math.ceil(allLabelsToRender.length / labelsPerPage);
        let printHtml = '';

        for (let i = 0; i < numPages; i++) {
            const pageLabels = allLabelsToRender.slice(i * labelsPerPage, (i + 1) * labelsPerPage);
            let pageGridHtml = `<div class="label-page" style="display: grid; grid-template-columns: repeat(${layout.cols}, 1fr); width: 19cm; height: 27.7cm; page-break-before: always;">`;
            
            pageLabels.forEach(item => {
                const qrUrl = (mode === 'product' && selectedOrderId)
                    ? `${window.location.origin}/public/label/${item.qrCodeParam}?orderId=${selectedOrderId}`
                    : `${window.location.origin}/public/label/${item.qrCodeParam}`;
                    
                const sectorHtml = (labelOptions.showSector && selectedSectorName)
                    ? `<div style="width: 100%; background-color: #000; color: #fff; font-weight: bold; font-size: 6pt; padding: 1px 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${selectedSectorName}</div>`
                    : '';
                const qrCodeHtml = labelOptions.showQRCode 
                    ? `<img src="${qrMap.get(qrUrl) || ''}" alt="QR" width="40" height="40" style="margin: 4px auto;" />` 
                    : '';
                const idLabel = mode === 'product' ? 'ID' : 'Tomb';
                const idHtml = labelOptions.showId ? `<span>${idLabel}: ${item.displayId}</span>` : '';
                const categoryHtml = labelOptions.showCategory ? `<span style="font-weight: 600; max-width: 50%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${item.categoryOrDetail || ''}</span>` : '';
                const descriptionHtml = labelOptions.showDescription ? `<p style="font-size: 6pt; line-height: 1.1; font-style: italic; color: #000; margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${item.description || ''}</p>` : '';
                const priceHtml = (labelOptions.showPrice && item.priceOrValue !== undefined) 
                    ? `<div style="font-weight: bold; font-size: 7pt; color: #000; text-align: center; width: 100%; margin-top: 4px;">${item.priceOrValue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 })}</div>` 
                    : '';

                pageGridHtml += `
                    <div style="box-sizing: border-box; display: flex; flex-direction: column; justify-content: flex-start; align-items: center; text-align: center; overflow: hidden; border: 1px dotted #ccc;">
                        ${sectorHtml}
                        <div style="padding: 4px; display: flex; flex-direction: column; justify-content: space-between; align-items: center; flex-grow: 1; width: 100%;">
                            <div style="width: 100%;">
                                <p style="font-weight: bold; font-size: 8pt; line-height: 1.1; margin: 0; color: #000;">${item.name}</p>
                                ${descriptionHtml}
                            </div>
                            ${qrCodeHtml}
                            <div style="width: 100%; font-size: 6pt; color: #000;">
                                 <div style="display: flex; justify-content: space-between; align-items: center; width: 100%;">${idHtml}${categoryHtml}</div>
                                 ${priceHtml}
                            </div>
                        </div>
                    </div>
                `;
            });

             const remainingCells = labelsPerPage - pageLabels.length;
             for (let j = 0; j < remainingCells; j++) {
                pageGridHtml += `<div style="border: 1px dotted #ccc; box-sizing: border-box;"></div>`;
             }

            pageGridHtml += `</div>`;
            printHtml += pageGridHtml;
        }

        const printWindow = window.open('', '_blank');
        if (printWindow) {
            printWindow.document.write(`
                <html>
                    <head><title>Imprimir Etiquetas</title>
                    <style>
                        @media print {
                            @page { size: A4 portrait; margin: 1cm; }
                            body { margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                            .label-page { page-break-after: page; }
                            .label-page:first-child { page-break-before: auto; }
                        }
                    </style>
                    </head>
                    <body>${printHtml}</body>
                </html>
            `);
            printWindow.document.close();
            setTimeout(() => {
                printWindow.focus();
                printWindow.print();
                printWindow.close();
            }, 500);
        }
    };

    return (
        <div className="space-y-6">
            <h1 className="text-2xl font-bold text-gray-800">Gerador de Etiquetas</h1>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
                
                {/* --- Controls Pane --- */}
                <Card className="lg:col-span-1 space-y-6 p-4">
                    {/* --- Source Mode Toggle --- */}
                    <div className="space-y-4">
                         <h2 className="text-lg font-semibold text-gray-800 pb-2 border-b">Modo de Etiqueta</h2>
                         <div className="flex bg-gray-100 p-1 rounded-lg">
                            <button
                                onClick={() => setMode('product')}
                                className={`flex-1 py-2 px-4 text-sm font-medium rounded-md transition-colors ${mode === 'product' ? 'bg-white text-primary-600 shadow' : 'text-gray-600 hover:text-gray-900'}`}
                            >
                                Produtos / Estoque
                            </button>
                            <button
                                onClick={() => setMode('patrimony')}
                                className={`flex-1 py-2 px-4 text-sm font-medium rounded-md transition-colors ${mode === 'patrimony' ? 'bg-white text-primary-600 shadow' : 'text-gray-600 hover:text-gray-900'}`}
                            >
                                Patrimônio
                            </button>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <h2 className="text-lg font-semibold text-gray-800 pb-2 border-b">
                            Passo 0: Origem / Vinculação (Opcional)
                        </h2>
                        
                        {mode === 'product' && (
                            <div className="bg-blue-50/50 p-4 rounded-lg border border-blue-100 mb-4">
                                <Select label="Vincular a um Pedido" value={selectedOrderId} onChange={e => setSelectedOrderId(e.target.value)}>
                                    <option value="">Nenhum Pedido (Avulso)</option>
                                    {orders.filter(o => o.status === 'Autorizado').map(order => (
                                        <option key={order.id} value={order.id}>
                                            Pedido #{order.id.slice(-5).toUpperCase()} - {new Date(order.createdAt).toLocaleDateString()}
                                        </option>
                                    ))}
                                </Select>
                                <p className="text-xs text-primary-600 mt-1">Ao selecionar um pedido, os itens serão preenchidos automaticamente e o QR Code direcionará para os detalhes deste pedido.</p>
                            </div>
                        )}

                        <Select label={mode === 'product' ? 'Setor de Destino' : 'Setor do Patrimônio (Opcional no layout)'} value={selectedSectorId} onChange={e => setSelectedSectorId(e.target.value)}>
                            <option value="">Nenhum / Uso Geral</option>
                            {(mode === 'product' ? sectors : patrimonySectors).map(sector => <option key={sector.id} value={sector.id}>{sector.name}</option>)}
                        </Select>
                    </div>
                    
                    <div>
                        <h2 className="text-lg font-semibold text-gray-800 pb-2 border-b mb-4">
                            Passo 1: Adicionar {mode === 'product' ? 'Produtos' : 'Patrimônios'}
                        </h2>
                        <div className="border-b pb-4">
                             <Input placeholder="Buscar..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} icon={<SearchIcon />} />
                        </div>
                        <ul className="max-h-48 overflow-y-auto divide-y">
                            {filteredItems.map(item => (
                                <li key={item.id} className="p-3 flex justify-between items-center">
                                    <span className="text-sm text-gray-800">{item.name} {mode === 'patrimony' && (item as Patrimony).tagNumber ? ` (#${(item as Patrimony).tagNumber})` : ''}</span>
                                    <Button variant="secondary" className="px-2 py-1 text-xs" onClick={() => addItemToPrint(item.id)}>Adicionar</Button>
                                </li>
                            ))}
                            {filteredItems.length === 0 && <li className="p-4 text-sm text-center text-gray-500">Nenhum item encontrado.</li>}
                        </ul>
                    </div>

                    <div>
                        <h2 className="text-lg font-semibold text-gray-800 pb-2 border-b mb-4">Passo 2: Fila de Impressão</h2>
                        <ul className="max-h-48 overflow-y-auto divide-y">
                             {selectedItemsForList.map(item => (
                                <li key={item.id} className="p-3 flex justify-between items-center">
                                    <span className="text-sm text-gray-800 flex-1 truncate pr-2">{item.name}</span>
                                    <div className="flex items-center gap-2">
                                        <Input type="number" className="w-20 !py-1 text-center" min="1" value={itemsToPrint.get(item.id) || 1} onChange={e => updateItemQuantity(item.id, parseInt(e.target.value, 10))} />
                                        <button onClick={() => removeItemToPrint(item.id)} className="text-red-500 hover:text-red-700 p-1"><TrashIcon /></button>
                                    </div>
                                </li>
                            ))}
                            {selectedItemsForList.length === 0 && <li className="p-4 text-sm text-center text-gray-500">Nenhum item na fila.</li>}
                        </ul>
                    </div>
                    
                     <div>
                        <h2 className="text-lg font-semibold text-gray-800 pb-2 border-b mb-4">Passo 3: Opções de Impressão</h2>
                        <div className="space-y-4">
                            <Select label="Layout da Folha" value={layoutKey} onChange={e => setLayoutKey(e.target.value as LayoutKey)}>
                                {Object.entries(LABEL_LAYOUTS).map(([key, value]) => (
                                    <option key={key} value={key}>{value.name}</option>
                                ))}
                            </Select>
                            <div>
                                <h3 className="block text-sm font-medium text-gray-700 mb-2">Conteúdo da Etiqueta</h3>
                                <div className="grid grid-cols-2 gap-2 text-sm text-black">
                                    <label className="flex items-center gap-2">
                                        <input type="checkbox" checked={labelOptions.showId} onChange={() => handleOptionChange('showId')} /> {mode === 'product' ? 'ID' : 'Tombamento'}
                                    </label>
                                    <label className="flex items-center gap-2">
                                        <input type="checkbox" checked={labelOptions.showCategory} onChange={() => handleOptionChange('showCategory')} /> {mode === 'product' ? 'Categoria' : 'Exibir Data'}
                                    </label>
                                    {mode === 'product' && (
                                        <label className="flex items-center gap-2">
                                            <input type="checkbox" checked={labelOptions.showPrice} onChange={() => handleOptionChange('showPrice')} /> Preço
                                        </label>
                                    )}
                                    <label className="flex items-center gap-2">
                                        <input type="checkbox" checked={labelOptions.showDescription} onChange={() => handleOptionChange('showDescription')} /> Descrição
                                    </label>
                                    {selectedSectorId && (
                                        <label className="flex items-center gap-2"><input type="checkbox" checked={labelOptions.showSector} onChange={() => handleOptionChange('showSector')} /> Setor</label>
                                    )}
                                    <label className="flex items-center gap-2"><input type="checkbox" checked={labelOptions.showQRCode} onChange={() => handleOptionChange('showQRCode')} /> QR Code</label>
                                </div>
                            </div>
                        </div>
                    </div>
                    
                    <Button onClick={handlePrint} className="w-full flex items-center justify-center mt-4" disabled={allLabelsToRender.length === 0}>
                        <PrintIcon />
                        Gerar e Imprimir Etiquetas ({allLabelsToRender.length})
                    </Button>
                </Card>

                {/* --- Preview Pane --- */}
                <div className="lg:col-span-2">
                     <Card className="p-4 sticky top-6 bg-gray-100">
                        <h2 className="text-lg font-semibold text-gray-800 mb-4">Pré-visualização (Página 1 de {Math.ceil(allLabelsToRender.length / (layout.rows * layout.cols)) || 1})</h2>
                        <div 
                            id="printable-labels-preview"
                            className="grid bg-white shadow-inner mx-auto"
                            style={{
                                gridTemplateColumns: `repeat(${layout.cols}, 1fr)`,
                                aspectRatio: '210 / 297',
                                width: '100%',
                                maxWidth: '40rem'
                            }}
                        >
                            {allLabelsToRender.slice(0, layout.rows * layout.cols).map((item, index) => {
                                const previewQrUrl = (mode === 'product' && selectedOrderId) 
                                    ? `${window.location.origin}/public/label/${item.qrCodeParam}?orderId=${selectedOrderId}`
                                    : `${window.location.origin}/public/label/${item.qrCodeParam}`;
                                    
                                return (
                                    <Label 
                                        key={`${item.id}-${index}`} 
                                        item={item} 
                                        options={{...labelOptions, qrCodeUrl: previewQrUrl}} 
                                        sectorName={selectedSectorName} 
                                        mode={mode}
                                    />
                                );
                            })}
                        </div>
                     </Card>
                </div>
            </div>
        </div>
    );
};

export default Labels;
