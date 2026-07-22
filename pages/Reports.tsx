
import React, { useState } from 'react';
import { useData } from '../context/DataContext';
import { OrderStatus, Category, Order, ProductEntry, Product, Sector, PatrimonySector } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';

type ReportCategory = 'accounting' | 'kardex' | 'financial' | 'sectors' | 'patrimony' | 'entries' | 'exits';

interface FilterState {
    startDate: string;
    endDate: string;
    categoryId: string;
    productId: string;
    sectorId: string;
    stockFilter: 'available' | 'all';
}

const Reports: React.FC = () => {
    const { orders, products, productEntries, categories, sectors, productPriceStats, patrimonies, patrimonySectors } = useData();
    const [activeTab, setActiveTab] = useState<ReportCategory>('accounting');
    
    const today = new Date().toISOString().split('T')[0];
    const firstDayOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];

    const [filters, setFilters] = useState<FilterState>({
        startDate: firstDayOfMonth,
        endDate: today,
        categoryId: 'all',
        productId: 'all',
        sectorId: 'all',
        stockFilter: 'available'
    });

    const getTabClass = (id: ReportCategory) => 
        `py-4 px-4 border-b-2 font-medium text-[13px] transition-colors whitespace-nowrap ${
            activeTab === id ? 'border-blue-700 text-apple-blue' : 'border-transparent text-gray-600 hover:text-gray-900'
        }`;

    const formatCurrency = (value: number) => {
        return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 });
    };

    // Função para arredondar valores para 2 casas decimais com precisão matemática
    const roundToTwo = (num: number) => {
        return +(Math.round(Number(num + "e+2")) + "e-2");
    };

    const downloadCSV = (filename: string, headers: string[], rows: (string | number)[][], footer?: string[]) => {
        const contentLines = [
            headers.join(';'),
            ...rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(';'))
        ];

        if (footer) {
            contentLines.push(''); 
            contentLines.push(footer.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(';'));
        }

        const content = contentLines.join('\n');
        const blob = new Blob(["\ufeff" + content], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.setAttribute("download", `${filename}_${today}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const generatePdf = (title: string, subtitle: string, headers: string[], rows: (string | number)[][], footer?: string[]) => {
        const printWindow = window.open('', '_blank');
        if (!printWindow) return;

        const html = `
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="UTF-8">
                <title>${title}</title>
                <script src="https://cdn.tailwindcss.com"></script>
                <style>
                    @page { size: landscape; margin: 1cm; }
                    body { font-family: 'Courier New', Courier, monospace; font-size: 8pt; }
                    table { width: 100%; border-collapse: collapse; margin-top: 15px; }
                    th { background-color: #f3f4f6; border: 1px solid #d1d5db; padding: 6px; text-transform: uppercase; font-size: 7pt; }
                    td { border: 1px solid #d1d5db; padding: 4px; vertical-align: middle; }
                    .text-right { text-align: right; }
                    .font-bold { font-weight: bold; }
                    .bg-gray-50 { background-color: #f9fafb; }
                </style>
            </head>
            <body class="p-4">
                <div class="flex justify-between items-start border-b-2 border-black pb-2 mb-4">
                    <div>
                        <h1 class="text-[22px] font-semibold uppercase">${title}</h1>
                        <p class="text-[13px] font-semibold">${subtitle}</p>
                    </div>
                    <div class="text-right text-[12px]">
                        <p>GAP - GESTÃO DE ALMOXARIFADO E PATRIMÔNIO</p>
                        <p>EMISSÃO: ${new Date().toLocaleString('pt-BR')}</p>
                    </div>
                </div>
                <table>
                    <thead>
                        <tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr>
                    </thead>
                    <tbody>
                        ${rows.map((row, i) => `
                            <tr class="${i % 2 === 0 ? '' : 'bg-apple-bg/50'}">
                                ${row.map((cell, idx) => `<td class="${idx >= 3 ? 'text-right' : ''}">${cell}</td>`).join('')}
                            </tr>
                        `).join('')}
                    </tbody>
                    ${footer ? `
                        <tbody>
                            <tr class="bg-gray-50 font-bold">
                                <td colspan="${headers.length - 1}" class="text-right p-2 border-t-2 border-black">${footer[0]}</td>
                                <td class="text-right p-2 border-t-2 border-black">${footer[1]}</td>
                            </tr>
                        </tbody>
                    ` : ''}
                </table>
            </body>
            </html>
        `;

        printWindow.document.write(html);
        printWindow.document.close();
        setTimeout(() => { printWindow.print(); }, 500);
    };

    const reportAccountingInventory = (format: 'pdf' | 'csv') => {
        const start = new Date(filters.startDate);
        const end = new Date(filters.endDate);
        end.setHours(23, 59, 59);

        // Filtra apenas produtos ATIVOS conforme pedido pelo usuário
        const activeProducts = products.filter(p => ((p as any).isActive !== false) && (filters.categoryId === 'all' || p.category?.id === filters.categoryId));

        const headers = ["Cod", "Item", "Unid", "Sald. Ant.", "Entradas", "Saídas", "Sald. Atual", "Custo Méd.", "Total R$"];
        let runningTotal = 0;
        const onlyAvailable = filters.stockFilter === 'available';

        const filteredRows = activeProducts.map(p => {
                const pId = p.id;
                
                // --- Cálculo Ancora (Estoque Real -> Passado) ---
                // Começamos com a quantidade REAL do banco de dados (Hoje)
                const currentQty = p.quantity || 0;

                // Movimentações APÓS a data final do relatório
                const entriesAfterEnd = productEntries
                    .filter(e => new Date(e.issueDate) > end)
                    .flatMap(e => e.items).filter(i => (i.productId?.id || i.productId) === pId)
                    .reduce((sum, i) => sum + i.quantity, 0);
                
                const exitsAfterEnd = orders
                    .filter(o => {
                        const d = new Date(o.authorizedAt || o.createdAt);
                        return o.status === OrderStatus.Authorized && d > end;
                    })
                    .flatMap(o => o.items).filter(i => (i.productId?.id || i.productId) === pId)
                    .reduce((sum, i) => sum + i.quantity, 0);

                // Saldo Final no relatório = Saldo Hoje - Entradas Futuras + Saídas Futuras
                const finalBalance = currentQty - entriesAfterEnd + exitsAfterEnd;

                // Movimentações DENTRO do período
                const periodEntriesQty = productEntries
                    .filter(e => { const d = new Date(e.issueDate); return d >= start && d <= end; })
                    .flatMap(e => e.items).filter(i => (i.productId?.id || i.productId) === pId)
                    .reduce((sum, i) => sum + i.quantity, 0);
                
                const periodExitsQty = orders
                    .filter(o => {
                        const d = new Date(o.authorizedAt || o.createdAt);
                        return o.status === OrderStatus.Authorized && d >= start && d <= end;
                    })
                    .flatMap(o => o.items).filter(i => (i.productId?.id || i.productId) === pId)
                    .reduce((sum, i) => sum + i.quantity, 0);

                // Saldo Anterior = Saldo Final - Entradas Período + Saídas Período
                const initialBalance = finalBalance - periodEntriesQty + periodExitsQty;
                
                // Custo Médio Ponderado (idêntico à lógica da aba Produtos para consistência)
                const relevantEntries = productEntries
                    .filter(e => new Date(e.issueDate) <= end)
                    .flatMap(e => e.items)
                    .filter(i => (i.productId?.id || i.productId) === pId);

                const totalInvested = relevantEntries.reduce((acc, i) => acc + (i.quantity * i.price), 0);
                const totalQuantityEntered = relevantEntries.reduce((acc, i) => acc + i.quantity, 0);
                const cost = totalQuantityEntered > 0 ? (totalInvested / totalQuantityEntered) : (p.price || 0);
                
                const lineTotal = finalBalance * cost;

                return {
                    finalBalance,
                    row: [
                        p.id.slice(-5).toUpperCase(),
                        p.name,
                        p.unit,
                        initialBalance,
                        periodEntriesQty,
                        periodExitsQty,
                        finalBalance,
                        cost.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                        lineTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                    ],
                    lineTotal
                };
            })
            .filter(item => !onlyAvailable || item.finalBalance > 0);

        const rows = filteredRows.map(item => {
            runningTotal = runningTotal + item.lineTotal;
            return item.row;
        });

        const pdfTitle = onlyAvailable ? "Inventário de Estoque Disponível" : "Inventário Geral de Estoque";
        if (format === 'pdf') {
            generatePdf(pdfTitle, `Período: ${filters.startDate} a ${filters.endDate}`, headers, rows, [
                "VALOR TOTAL DO ESTOQUE:", 
                formatCurrency(roundToTwo(runningTotal))
            ]);
        } else {
            const csvFooter = Array(headers.length).fill("");
            csvFooter[headers.length - 2] = "VALOR TOTAL DO ESTOQUE:";
            csvFooter[headers.length - 1] = roundToTwo(runningTotal).toFixed(2).replace('.', ',');
            downloadCSV("inventario_estoque", headers, rows, csvFooter);
        }
    };

    const reportKardex = (format: 'pdf' | 'csv') => {
        if (filters.productId === 'all') {
            alert("Selecione um produto específico para gerar o Kardex.");
            return;
        }

        const product = products.find(p => p.id === filters.productId);
        const start = new Date(filters.startDate);
        const end = new Date(filters.endDate);
        end.setHours(23,59,59);

        const headers = ["Data", "Tipo", "Doc/NF", "Origem/Destino", "Qtd Ent", "Unit. NF", "Qtd Saí", "Saldo"];
        let runningBalance = 0;

        const prevEntries = productEntries.filter(e => new Date(e.issueDate) < start)
            .flatMap(e => e.items).filter(i => (i.productId?.id || i.productId) === product?.id).reduce((sum, i) => sum + i.quantity, 0);
        const prevExits = orders.filter(o => o.status === OrderStatus.Authorized && new Date(o.authorizedAt || o.createdAt) < start)
            .flatMap(o => o.items).filter(i => (i.productId?.id || i.productId) === product?.id).reduce((sum, i) => sum + i.quantity, 0);
        runningBalance = prevEntries - prevExits;

        const movements: any[] = [];
        productEntries.filter(e => { const d = new Date(e.issueDate); return d >= start && d <= end; })
            .forEach(e => {
                const item = e.items.find(i => (i.productId?.id || i.productId) === product?.id);
                if (item) movements.push({ date: new Date(e.issueDate), type: "ENTRADA", doc: `NF ${e.invoiceNumber}`, source: e.supplierId?.name || "N/A", in: item.quantity, price: item.price, out: 0 });
            });

        orders.filter(o => { const d = new Date(o.authorizedAt || o.createdAt); return o.status === OrderStatus.Authorized && d >= start && d <= end; })
            .forEach(o => {
                const item = o.items.find(i => (i.productId?.id || i.productId) === product?.id);
                if (item) movements.push({ date: new Date(o.authorizedAt || o.createdAt), type: "SAÍDA", doc: `PED #${o.id.slice(-6).toUpperCase()}`, source: o.sectorId?.name || "N/A", in: 0, price: 0, out: item.quantity });
            });

        movements.sort((a, b) => a.date.getTime() - b.date.getTime());

        const rows = [
            [filters.startDate, "SALDO INICIAL", "-", "Abertura", 0, "-", 0, runningBalance],
            ...movements.map(m => {
                runningBalance = runningBalance + m.in - m.out;
                return [m.date.toLocaleDateString('pt-BR'), m.type, m.doc, m.source, m.in || "-", m.price ? m.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : "-", m.out || "-", runningBalance];
            })
        ];

        if (format === 'pdf') {
            generatePdf(`Ficha Kardex: ${product?.name}`, `Período: ${filters.startDate} a ${filters.endDate}`, headers, rows);
        } else {
            downloadCSV(`kardex_${product?.id}`, headers, rows);
        }
    };

    const reportConsumptionBySector = (format: 'pdf' | 'csv') => {
        const start = new Date(filters.startDate);
        const end = new Date(filters.endDate);
        end.setHours(23, 59, 59);

        const headers = ["Setor", "Qtd Total Itens", "Valor Total Requisitado"];
        let runningGrandTotal = 0;

        const rows = sectors.map(s => {
            const sectorOrders = orders.filter(o => 
                (o.sectorId?.id || o.sectorId) === s.id && o.status === OrderStatus.Authorized &&
                new Date(o.authorizedAt || o.createdAt) >= start && new Date(o.authorizedAt || o.createdAt) <= end
            );

            let sectorTotalValue = 0;
            let totalItems = 0;

            sectorOrders.forEach(o => {
                o.items.forEach(item => {
                    totalItems += item.quantity;
                    const p = products.find(prod => prod.id === (item.productId?.id || item.productId));
                    const allEntries = productEntries.flatMap(e => e.items).filter(i => (i.productId?.id || i.productId) === p?.id);
                    const totalInvested = allEntries.reduce((acc, i) => acc + (i.quantity * i.price), 0);
                    const totalQty = allEntries.reduce((acc, i) => acc + i.quantity, 0);
                    const cost = totalQty > 0 ? (totalInvested / totalQty) : (p?.price || 0);
                    
                    // CORREÇÃO: Arredondar o subtotal do item antes de somar ao setor
                    const itemValue = roundToTwo(item.quantity * cost);
                    sectorTotalValue = roundToTwo(sectorTotalValue + itemValue);
                });
            });

            runningGrandTotal = roundToTwo(runningGrandTotal + sectorTotalValue);
            return [s.name, totalItems, sectorTotalValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })];
        });

        if (format === 'pdf') {
            generatePdf("Consumo por Setor (Financeiro)", `Período: ${filters.startDate} a ${filters.endDate}`, headers, rows, ["TOTAL GERAL DE CONSUMO:", formatCurrency(runningGrandTotal)]);
        } else {
            const csvFooter = ["", "TOTAL GERAL DE CONSUMO:", runningGrandTotal.toFixed(2).replace('.', ',')];
            downloadCSV("consumo_setores", headers, rows, csvFooter);
        }
    };
    
    const reportPatrimony = (format: 'pdf' | 'csv') => {
        const headers = ["Tombamento", "Nome", "Setor", "Status", "Aquisição", "Valor R$"];
        let runningTotal = 0;

        const rows = patrimonies
            .filter(p => {
                const pSectorId = typeof p.sector === 'object' ? p.sector.id : p.sector;
                return filters.sectorId === 'all' || pSectorId === filters.sectorId;
            })
            .map(p => {
                const sectorName = typeof p.sector === 'object' ? (p.sector as any).name : patrimonySectors.find(s => s.id === (p.sector as any))?.name || 'N/A';
                const date = new Date(p.acquisitionDate).toLocaleDateString('pt-BR');
                const val = Number(p.value) || 0;
                runningTotal += val;

                return [
                    p.tagNumber,
                    p.name,
                    sectorName,
                    p.status,
                    date,
                    val.toLocaleString('pt-BR', { minimumFractionDigits: 2 })
                ];
            });

        if (format === 'pdf') {
            generatePdf("Relatório de Patrimônios", "Colégio Americano Batista - Inventário de Bens", headers, rows, ["VALOR TOTAL PATRIMONIAL:", formatCurrency(runningTotal)]);
        } else {
            const csvFooter = ["", "", "", "", "VALOR TOTAL PATRIMONIAL:", runningTotal.toFixed(2).replace('.', ',')];
            downloadCSV("relatorio_patrimonio", headers, rows, csvFooter);
        }
    };
    const reportProductExits = (format: 'pdf' | 'csv') => {
        const start = new Date(filters.startDate);
        const end = new Date(filters.endDate);
        end.setHours(23, 59, 59);

        const headers = ["Cód", "Produto", "Unid", "Setor", "Qtd Total Saída", "Custo Médio", "Total R$"];
        let runningTotalValue = 0;
        let runningTotalQty = 0;

        // Agrupar saídas por produto (e setor se filtrado) no período
        interface ExitSummary { name: string; unit: string; sectorName: string; qty: number; totalVal: number; categoryId: string; }
        const summaryMap = new Map<string, ExitSummary>();

        orders
            .filter(o => {
                const d = new Date(o.authorizedAt || o.createdAt);
                const sectorMatch = filters.sectorId === 'all' || (o.sectorId?.id || o.sectorId) === filters.sectorId;
                return o.status === OrderStatus.Authorized && d >= start && d <= end && sectorMatch;
            })
            .forEach(o => {
                const sectorName = o.sectorId?.name || 'N/A';
                o.items.forEach(item => {
                    const pId = (item.productId?.id || (item.productId as unknown)) as string;
                    const p = products.find(prod => prod.id === pId);
                    if (!p) return;

                    // Filtro por categoria
                    if (filters.categoryId !== 'all' && p.category?.id !== filters.categoryId) return;

                    // Custo médio ponderado até a data final
                    const relevantEntries = productEntries
                        .filter(e => new Date(e.issueDate) <= end)
                        .flatMap(e => e.items)
                        .filter(i => (i.productId?.id || i.productId) === pId);
                    const totalInvested = relevantEntries.reduce((acc, i) => acc + (i.quantity * i.price), 0);
                    const totalQtyEntered = relevantEntries.reduce((acc, i) => acc + i.quantity, 0);
                    const cost = totalQtyEntered > 0 ? (totalInvested / totalQtyEntered) : (p.price || 0);

                    const mapKey = filters.sectorId === 'all' ? pId : `${pId}_${o.sectorId?.id || o.sectorId}`;
                    const existing = summaryMap.get(mapKey) || { name: p.name, unit: p.unit, sectorName, qty: 0, totalVal: 0, categoryId: p.category?.id || '' };
                    existing.qty += item.quantity;
                    existing.totalVal = roundToTwo(existing.totalVal + roundToTwo(item.quantity * cost));
                    summaryMap.set(mapKey, existing);
                });
            });

        const rows = Array.from(summaryMap.entries()).map(([id, data]) => {
            runningTotalValue = roundToTwo(runningTotalValue + data.totalVal);
            runningTotalQty += data.qty;
            const avgCost = data.qty > 0 ? data.totalVal / data.qty : 0;

            return [
                id.slice(-5).toUpperCase(),
                data.name,
                data.unit,
                data.sectorName,
                data.qty,
                avgCost.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                data.totalVal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
            ];
        });

        if (format === 'pdf') {
            generatePdf(
                "Relatório de Saídas de Material",
                `Período: ${filters.startDate} a ${filters.endDate}`,
                headers,
                rows,
                ["TOTAIS NO PERÍODO:", `${runningTotalQty} itens | ${formatCurrency(runningTotalValue)}`]
            );
        } else {
            const csvFooter = Array(headers.length).fill("");
            csvFooter[headers.length - 2] = "VALOR TOTAL SAÍDAS:";
            csvFooter[headers.length - 1] = runningTotalValue.toFixed(2).replace('.', ',');
            downloadCSV("saidas_periodo", headers, rows, csvFooter);
        }
    };

    const reportProductEntries = (format: 'pdf' | 'csv') => {
        const start = new Date(filters.startDate);
        const end = new Date(filters.endDate);
        end.setHours(23, 59, 59);

        const headers = ["Cód", "Produto", "Unid", "Qtd Total Entrada", "Vlr Médio NF", "Total R$"];
        let runningTotalValue = 0;
        let runningTotalQty = 0;

        // Agrupar entradas por produto no período
        const summaryMap = new Map<string, { name: string, unit: string, qty: number, totalVal: number }>();

        productEntries
            .filter(e => {
                const d = new Date(e.issueDate);
                return d >= start && d <= end;
            })
            .forEach(e => {
                e.items.forEach(item => {
                    const pId = (item.productId?.id || (item.productId as unknown)) as string;
                    const p = products.find(prod => prod.id === pId);
                    if (!p) return;

                    const existing = summaryMap.get(pId) || { name: p.name, unit: p.unit, qty: 0, totalVal: 0 };
                    existing.qty += item.quantity;
                    existing.totalVal += (item.quantity * item.price);
                    summaryMap.set(pId, existing);
                });
            });

        const rows = Array.from(summaryMap.entries()).map(([id, data]) => {
            const avgPrice = data.qty > 0 ? (data.totalVal / data.qty) : 0;
            const lineTotal = data.totalVal;
            
            runningTotalValue += lineTotal;
            runningTotalQty += data.qty;

            return [
                id.slice(-5).toUpperCase(),
                data.name,
                data.unit,
                data.qty,
                avgPrice.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                lineTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
            ];
        });

        if (format === 'pdf') {
            generatePdf(
                "Relatório de Entradas (Produtos e Valores)", 
                `Período: ${filters.startDate} a ${filters.endDate}`, 
                headers, 
                rows, 
                ["TOTAIS NO PERÍODO:", `${runningTotalQty} itens | ${formatCurrency(runningTotalValue)}`]
            );
        } else {
            const csvFooter = Array(headers.length).fill("");
            csvFooter[headers.length - 2] = "VALOR TOTAL ENTRADAS:";
            csvFooter[headers.length - 1] = runningTotalValue.toFixed(2).replace('.', ',');
            downloadCSV("entradas_periodo", headers, rows, csvFooter);
        }
    };

    return (
        <div className="space-y-6">
            <h1 className="text-[28px] font-semibold tracking-tight text-gray-900">Relatórios Gerenciais e Fiscais</h1>
            <Card>
                <div className="border-b overflow-x-auto bg-apple-bg/50">
                    <nav className="flex px-4">
                        <button onClick={() => setActiveTab('accounting')} className={getTabClass('accounting')}>Inventário Contábil</button>
                        <button onClick={() => setActiveTab('entries')} className={getTabClass('entries')}>Entradas por Período</button>
                        <button onClick={() => setActiveTab('exits')} className={getTabClass('exits')}>Saídas por Período</button>
                        <button onClick={() => setActiveTab('kardex')} className={getTabClass('kardex')}>Ficha Kardex (Rastreio)</button>
                        <button onClick={() => setActiveTab('sectors')} className={getTabClass('sectors')}>Consumo por Setor</button>
                        <button onClick={() => setActiveTab('patrimony')} className={getTabClass('patrimony')}>Patrimônios</button>
                    </nav>
                </div>

                <div className="p-6 space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <Input label="Data Inicial" type="date" value={filters.startDate} onChange={e => setFilters({...filters, startDate: e.target.value})} />
                        <Input label="Data Final" type="date" value={filters.endDate} onChange={e => setFilters({...filters, endDate: e.target.value})} />
                        
                        {activeTab === 'accounting' && (
                            <Select label="Filtrar Categoria" value={filters.categoryId} onChange={e => setFilters({...filters, categoryId: e.target.value})}>
                                <option value="all">Todas as Categorias</option>
                                {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </Select>
                        )}

                        {activeTab === 'accounting' && (
                            <Select label="Exibição do Estoque" value={filters.stockFilter} onChange={e => setFilters({...filters, stockFilter: e.target.value as 'available' | 'all'})}>
                                <option value="available">Somente com Estoque Disponível</option>
                                <option value="all">Todo o Estoque (Disponível e Indisponível)</option>
                            </Select>
                        )}

                        {activeTab === 'exits' && (
                            <Select label="Filtrar por Setor" value={filters.sectorId} onChange={e => setFilters({...filters, sectorId: e.target.value})}>
                                <option value="all">Todos os Setores</option>
                                {sectors.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                            </Select>
                        )}

                        {activeTab === 'exits' && (
                            <Select label="Filtrar por Categoria" value={filters.categoryId} onChange={e => setFilters({...filters, categoryId: e.target.value})}>
                                <option value="all">Todas as Categorias</option>
                                {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </Select>
                        )}

                        {activeTab === 'kardex' && (
                            <Select label="Selecionar Produto" value={filters.productId} onChange={e => setFilters({...filters, productId: e.target.value})}>
                                <option value="all">Selecione para detalhar...</option>
                                {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                            </Select>
                        )}

                        {activeTab === 'patrimony' && (
                            <Select label="Filtrar por Setor Específico" value={filters.sectorId} onChange={e => setFilters({...filters, sectorId: e.target.value})}>
                                <option value="all">Todos os Setores Específicos</option>
                                {patrimonySectors.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                            </Select>
                        )}
                    </div>

                    <div className="flex gap-2 justify-end border-t pt-4">
                        <Button variant="secondary" onClick={() => {
                            if (activeTab === 'accounting') reportAccountingInventory('csv');
                            if (activeTab === 'entries') reportProductEntries('csv');
                            if (activeTab === 'exits') reportProductExits('csv');
                            if (activeTab === 'kardex') reportKardex('csv');
                            if (activeTab === 'sectors') reportConsumptionBySector('csv');
                            if (activeTab === 'patrimony') reportPatrimony('csv');
                        }}>
                            Exportar Excel (CSV)
                        </Button>
                        <Button onClick={() => {
                            if (activeTab === 'accounting') reportAccountingInventory('pdf');
                            if (activeTab === 'entries') reportProductEntries('pdf');
                            if (activeTab === 'exits') reportProductExits('pdf');
                            if (activeTab === 'kardex') reportKardex('pdf');
                            if (activeTab === 'sectors') reportConsumptionBySector('pdf');
                            if (activeTab === 'patrimony') reportPatrimony('pdf');
                        }}>
                            Gerar Relatório (PDF)
                        </Button>
                    </div>

                    <div className="bg-apple-blue/10 p-4 rounded border border-blue-200 text-[12px] text-blue-800 leading-relaxed">
                        <p className="font-bold mb-1">Cálculo de Precisão Financeira:</p>
                        <ul className="list-disc ml-4 space-y-1">
                            <li><strong>Arredondamento:</strong> Somatória corrigida por linha para evitar erros de centavos (Ponto Flutuante).</li>
                            <li><strong>Consistência:</strong> PDF e Excel agora utilizam a mesma engine de cálculo de precisão.</li>
                        </ul>
                    </div>
                </div>
            </Card>
        </div>
    );
};

export default Reports;
