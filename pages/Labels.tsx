
import React, { useState, useMemo, useEffect } from 'react';
import QRCode from 'qrcode';
import { useData } from '../context/DataContext';
import type { Product, Patrimony } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import toast from 'react-hot-toast';

// --- Helper Icons ---
const SearchIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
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
// Folha A4 com margem de 1cm de cada lado (mesma margem usada no HTML de
// impressão) → área útil de 190mm x 277mm. O layout "Personalizado" usa essas
// medidas para calcular quantas etiquetas cabem, dado um tamanho em mm.
const PAGE_USABLE_WIDTH_MM = 190;
const PAGE_USABLE_HEIGHT_MM = 277;

const LABEL_LAYOUTS = {
  '3x7': { rows: 7, cols: 3, name: '3 colunas x 7 linhas (21 por pág.)' },
  '2x5': { rows: 5, cols: 2, name: '2 colunas x 5 linhas (10 por pág.)' },
  '4x10': { rows: 10, cols: 4, name: '4 colunas x 10 linhas (40 por pág.)' },
};
type PresetLayoutKey = keyof typeof LABEL_LAYOUTS;
type LayoutKey = PresetLayoutKey | 'custom';

type LabelMode = 'product' | 'patrimony';

// --- Label Content Options ---
interface LabelOptions {
    showId: boolean;
    showCategory: boolean; // Utilizado para categoria (produto) ou Tombamento (patrimônio)
    showQRCode: boolean;
    showDescription: boolean;
    showPrice: boolean; // Utilizado para preço (produto) ou Valor (patrimônio)
    showSector: boolean;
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
const Label: React.FC<{ item: PrintableItem; options: LabelOptions; sectorName?: string; mode: LabelMode; qrDataUrl?: string }> = ({ item, options, sectorName, mode, qrDataUrl }) => {
    return (
        <div className="label-item flex flex-col justify-start items-center text-center break-words overflow-hidden border border-dashed border-gray-300">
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

                {/* Middle: QR Code — gerado localmente (biblioteca `qrcode`), sem
                    depender de um serviço externo a cada impressão. */}
                {options.showQRCode && (
                    qrDataUrl ? (
                        <img
                            src={qrDataUrl}
                            alt={`QR Code para ${item.id}`}
                            className="my-1 mx-auto"
                            width="40"
                            height="40"
                            aria-hidden="true"
                        />
                    ) : (
                        <div className="my-1 mx-auto w-10 h-10 bg-gray-100 animate-pulse rounded" aria-hidden="true" />
                    )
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
    const [customWidthMm, setCustomWidthMm] = useState<number>(63.5);
    const [customHeightMm, setCustomHeightMm] = useState<number>(38.1);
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

    // Tamanho customizado: calcula quantas etiquetas cabem na área útil da
    // folha A4 (190mm x 277mm) a partir da largura/altura informadas em mm.
    const layout = useMemo(() => {
        if (layoutKey === 'custom') {
            const cols = Math.max(1, Math.floor(PAGE_USABLE_WIDTH_MM / Math.max(customWidthMm, 1)));
            const rows = Math.max(1, Math.floor(PAGE_USABLE_HEIGHT_MM / Math.max(customHeightMm, 1)));
            return { rows, cols, name: `Personalizado (${customWidthMm}mm x ${customHeightMm}mm) — ${rows * cols} por pág.` };
        }
        return LABEL_LAYOUTS[layoutKey];
    }, [layoutKey, customWidthMm, customHeightMm]);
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

    // URL que o QR Code de cada item aponta: a página pública /public/label/:id
    // (products e patrimônios usam o mesmo endpoint, que identifica o tipo).
    const buildLabelUrl = (item: PrintableItem) => (
        (mode === 'product' && selectedOrderId)
            ? `${window.location.origin}/public/label/${item.qrCodeParam}?orderId=${selectedOrderId}`
            : `${window.location.origin}/public/label/${item.qrCodeParam}`
    );

    // QR Codes são gerados localmente (biblioteca `qrcode`), não por um
    // serviço de terceiros: funciona offline, não vaza os IDs internos para
    // fora, e não depende da disponibilidade de uma API externa na hora de
    // imprimir centenas de etiquetas.
    const [qrDataUrls, setQrDataUrls] = useState<Map<string, string>>(new Map());
    const [isGeneratingQr, setIsGeneratingQr] = useState(false);

    useEffect(() => {
        if (!labelOptions.showQRCode || printableItems.length === 0) {
            setQrDataUrls(new Map());
            return;
        }
        let cancelled = false;
        setIsGeneratingQr(true);
        Promise.all(printableItems.map(async (item) => {
            const dataUrl = await QRCode.toDataURL(buildLabelUrl(item), { width: 160, margin: 1 });
            return [item.id, dataUrl] as const;
        }))
            .then(entries => { if (!cancelled) setQrDataUrls(new Map(entries)); })
            .catch(() => { if (!cancelled) toast.error('Erro ao gerar os QR Codes das etiquetas.'); })
            .finally(() => { if (!cancelled) setIsGeneratingQr(false); });
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [printableItems, labelOptions.showQRCode, mode, selectedOrderId]);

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

    const handlePrint = () => {
        const labelsPerPage = layout.rows * layout.cols;
        if (allLabelsToRender.length === 0) {
            alert('Adicione itens e quantidades para gerar as etiquetas.');
            return;
        }
        if (labelOptions.showQRCode && (isGeneratingQr || printableItems.some(item => !qrDataUrls.get(item.id)))) {
            alert('Aguarde a geração dos QR Codes terminar antes de imprimir.');
            return;
        }

        const numPages = Math.ceil(allLabelsToRender.length / labelsPerPage);
        let printHtml = '';

        for (let i = 0; i < numPages; i++) {
            const pageLabels = allLabelsToRender.slice(i * labelsPerPage, (i + 1) * labelsPerPage);
            let pageGridHtml = `<div class="label-page" style="display: grid; grid-template-columns: repeat(${layout.cols}, 1fr); width: 19cm; height: 27.7cm; page-break-before: always;">`;

            pageLabels.forEach(item => {
                const sectorHtml = (labelOptions.showSector && selectedSectorName)
                    ? `<div style="width: 100%; background-color: #000; color: #fff; font-weight: bold; font-size: 6pt; padding: 1px 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${selectedSectorName}</div>`
                    : '';
                const qrCodeHtml = (labelOptions.showQRCode && qrDataUrls.get(item.id))
                    ? `<img src="${qrDataUrls.get(item.id)}" alt="QR" width="40" height="40" style="margin: 4px auto;" />`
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
            <h1 className="text-[28px] font-semibold tracking-tight text-gray-900">Gerador de Etiquetas</h1>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
                
                {/* --- Controls Pane --- */}
                <Card className="lg:col-span-1 space-y-6 p-4">
                    {/* --- Source Mode Toggle --- */}
                    <div className="space-y-4">
                         <h2 className="text-lg font-semibold text-gray-900 pb-2 border-b">Modo de Etiqueta</h2>
                         <div className="flex bg-gray-50 p-1 rounded-xl">
                            <button
                                onClick={() => setMode('product')}
                                className={`flex-1 py-2 px-4 text-[13px] font-medium rounded-md transition-colors ${mode === 'product' ? 'bg-white text-apple-blue shadow' : 'text-gray-600 hover:text-gray-900'}`}
                            >
                                Produtos / Estoque
                            </button>
                            <button
                                onClick={() => setMode('patrimony')}
                                className={`flex-1 py-2 px-4 text-[13px] font-medium rounded-md transition-colors ${mode === 'patrimony' ? 'bg-white text-apple-blue shadow' : 'text-gray-600 hover:text-gray-900'}`}
                            >
                                Patrimônio
                            </button>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <h2 className="text-lg font-semibold text-gray-900 pb-2 border-b">
                            Passo 0: Origem / Vinculação (Opcional)
                        </h2>
                        
                        {mode === 'product' && (
                            <div className="bg-apple-blue/10/50 p-4 rounded-xl border border-blue-100 mb-4">
                                <SearchableSelect
                                    label="Vincular a um Pedido"
                                    value={selectedOrderId}
                                    onChange={setSelectedOrderId}
                                    options={[
                                        { value: '', label: 'Nenhum Pedido (Avulso)' },
                                        ...orders
                                            .filter(o => o.status === 'Autorizado')
                                            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                                            .map(order => ({
                                                value: order.id,
                                                label: `Pedido #${order.id.slice(-5).toUpperCase()} - ${new Date(order.createdAt).toLocaleDateString()}`,
                                            })),
                                    ]}
                                    emptyText="Nenhum pedido autorizado encontrado."
                                />
                                <p className="text-[12px] text-apple-blue mt-1">Ao selecionar um pedido, os itens serão preenchidos automaticamente e o QR Code direcionará para os detalhes deste pedido.</p>
                            </div>
                        )}

                        <SearchableSelect
                            label={mode === 'product' ? 'Setor de Destino' : 'Setor do Patrimônio (Opcional no layout)'}
                            value={selectedSectorId}
                            onChange={setSelectedSectorId}
                            options={[
                                { value: '', label: 'Nenhum / Uso Geral' },
                                ...[...(mode === 'product' ? sectors : patrimonySectors)]
                                    .sort((a, b) => a.name.localeCompare(b.name))
                                    .map(sector => ({ value: sector.id, label: sector.name })),
                            ]}
                            emptyText="Nenhum setor encontrado."
                        />
                    </div>
                    
                    <div>
                        <h2 className="text-lg font-semibold text-gray-900 pb-2 border-b mb-4">
                            Passo 1: Adicionar {mode === 'product' ? 'Produtos' : 'Patrimônios'}
                        </h2>
                        <div className="border-b pb-4">
                             <Input placeholder="Buscar..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} icon={<SearchIcon />} />
                        </div>
                        <ul className="max-h-48 overflow-y-auto divide-y">
                            {filteredItems.map(item => (
                                <li key={item.id} className="p-3 flex justify-between items-center">
                                    <span className="text-[13px] text-gray-900">{item.name} {mode === 'patrimony' && (item as Patrimony).tagNumber ? ` (#${(item as Patrimony).tagNumber})` : ''}</span>
                                    <Button variant="secondary" className="px-2 py-1 text-[12px]" onClick={() => addItemToPrint(item.id)}>Adicionar</Button>
                                </li>
                            ))}
                            {filteredItems.length === 0 && <li className="p-4 text-[13px] text-center text-gray-600">Nenhum item encontrado.</li>}
                        </ul>
                    </div>

                    <div>
                        <h2 className="text-lg font-semibold text-gray-900 pb-2 border-b mb-4">Passo 2: Fila de Impressão</h2>
                        <ul className="max-h-48 overflow-y-auto divide-y">
                             {selectedItemsForList.map(item => (
                                <li key={item.id} className="p-3 flex justify-between items-center">
                                    <span className="text-[13px] text-gray-900 flex-1 truncate pr-2">{item.name}</span>
                                    <div className="flex items-center gap-2">
                                        <Input type="number" className="w-20 !py-1 text-center" min="1" value={itemsToPrint.get(item.id) || 1} onChange={e => updateItemQuantity(item.id, parseInt(e.target.value, 10))} />
                                        <button onClick={() => removeItemToPrint(item.id)} className="text-apple-red hover:text-red-700 p-1"><TrashIcon /></button>
                                    </div>
                                </li>
                            ))}
                            {selectedItemsForList.length === 0 && <li className="p-4 text-[13px] text-center text-gray-600">Nenhum item na fila.</li>}
                        </ul>
                    </div>
                    
                     <div>
                        <h2 className="text-lg font-semibold text-gray-900 pb-2 border-b mb-4">Passo 3: Opções de Impressão</h2>
                        <div className="space-y-4">
                            <Select label="Layout da Folha" value={layoutKey} onChange={e => setLayoutKey(e.target.value as LayoutKey)}>
                                {Object.entries(LABEL_LAYOUTS).map(([key, value]) => (
                                    <option key={key} value={key}>{value.name}</option>
                                ))}
                                <option value="custom">Personalizado (informar tamanho em mm)</option>
                            </Select>
                            {layoutKey === 'custom' && (
                                <div className="grid grid-cols-2 gap-3 p-3 bg-gray-50 rounded-xl">
                                    <Input
                                        label="Largura (mm)"
                                        type="number"
                                        min="5"
                                        step="0.1"
                                        value={customWidthMm}
                                        onChange={e => setCustomWidthMm(parseFloat(e.target.value) || 1)}
                                    />
                                    <Input
                                        label="Altura (mm)"
                                        type="number"
                                        min="5"
                                        step="0.1"
                                        value={customHeightMm}
                                        onChange={e => setCustomHeightMm(parseFloat(e.target.value) || 1)}
                                    />
                                    <p className="col-span-2 text-[12px] text-gray-500 -mt-1">
                                        {layout.cols} coluna(s) x {layout.rows} linha(s) — {layout.rows * layout.cols} etiqueta(s) por página A4 (com margem de 1cm).
                                    </p>
                                </div>
                            )}
                            <div>
                                <h3 className="block text-[13px] font-medium text-gray-900 mb-2">Conteúdo da Etiqueta</h3>
                                <div className="grid grid-cols-2 gap-2 text-[13px] text-black">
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
                    
                    <Button
                        onClick={handlePrint}
                        className="w-full flex items-center justify-center mt-4"
                        disabled={allLabelsToRender.length === 0 || (labelOptions.showQRCode && isGeneratingQr)}
                    >
                        <PrintIcon />
                        {labelOptions.showQRCode && isGeneratingQr
                            ? 'Gerando QR Codes...'
                            : `Gerar e Imprimir Etiquetas (${allLabelsToRender.length})`}
                    </Button>
                </Card>

                {/* --- Preview Pane --- */}
                <div className="lg:col-span-2">
                     <Card className="p-4 sticky top-6 bg-gray-50">
                        <h2 className="text-lg font-semibold text-gray-900 mb-4">Pré-visualização (Página 1 de {Math.ceil(allLabelsToRender.length / (layout.rows * layout.cols)) || 1})</h2>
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
                            {allLabelsToRender.slice(0, layout.rows * layout.cols).map((item, index) => (
                                <Label
                                    key={`${item.id}-${index}`}
                                    item={item}
                                    options={labelOptions}
                                    sectorName={selectedSectorName}
                                    mode={mode}
                                    qrDataUrl={qrDataUrls.get(item.id)}
                                />
                            ))}
                        </div>
                     </Card>
                </div>
            </div>
        </div>
    );
};

export default Labels;
