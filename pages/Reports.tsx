
import React, { useState, useEffect, useMemo } from 'react';
import { useData } from '../context/DataContext';
import { OrderStatus, PatrimonyStatus, Sector } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { BarChart } from '../components/ui/BarChart';
import { PieChart } from '../components/ui/PieChart';
import { getAllSectorsIncludingInactive } from '../lib/api';
import toast from 'react-hot-toast';

type ReportCategory = 'accounting' | 'kardex' | 'financial' | 'sectors' | 'patrimony' | 'entries' | 'exits';

interface FilterState {
    startDate: string;
    endDate: string;
    categoryId: string;
    productId: string;
    sectorId: string;
    patrimonySectorId: string;
    stockFilter: 'available' | 'all';
}

const PREVIEW_ROW_LIMIT = 15;

const Reports: React.FC = () => {
    const { orders, products, productEntries, categories, sectors, patrimonies, patrimonySectors } = useData();
    const [activeTab, setActiveTab] = useState<ReportCategory>('accounting');

    // `products` do contexto já vem com includeInactive=true (usado em todo o
    // app), então já cobre produtos descontinuados com saldo residual. Já
    // `sectors` do contexto só traz ativos — relatórios financeiros por setor
    // precisam enxergar setores desativados que ainda têm pedidos antigos
    // vinculados, então buscamos essa lista completa à parte, só aqui.
    const [allSectors, setAllSectors] = useState<Sector[]>([]);

    useEffect(() => {
        let cancelled = false;
        getAllSectorsIncludingInactive()
            .then(s => { if (!cancelled) setAllSectors(s); })
            .catch(() => {
                if (!cancelled) {
                    toast.error('Não foi possível carregar setores desativados; o relatório de consumo por setor pode ficar incompleto para setores inativos.');
                }
            });
        return () => { cancelled = true; };
    }, []);

    const productsForReports = products;
    const sectorsForReports = allSectors.length > 0 ? allSectors : sectors;

    const today = new Date().toISOString().split('T')[0];
    const firstDayOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];

    const [filters, setFilters] = useState<FilterState>({
        startDate: firstDayOfMonth,
        endDate: today,
        categoryId: 'all',
        productId: 'all',
        sectorId: 'all',
        patrimonySectorId: 'all',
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
        const blob = new Blob(["﻿" + content], { type: 'text/csv;charset=utf-8;' });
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

    // ==========================================================================
    // Cálculos de cada relatório. Cada um é memoizado e usado tanto pela
    // pré-visualização em tela (tabela + gráfico) quanto pela exportação em
    // PDF/CSV — uma única fonte de verdade, para garantir que o que aparece
    // na tela seja exatamente o que sai no arquivo exportado.
    // ==========================================================================

    const start = useMemo(() => new Date(filters.startDate), [filters.startDate]);
    const end = useMemo(() => { const d = new Date(filters.endDate); d.setHours(23, 59, 59); return d; }, [filters.endDate]);

    const accountingItems = useMemo(() => {
        const onlyAvailable = filters.stockFilter === 'available';

        // Inclui produtos inativos (descontinuados) de propósito: um produto
        // desativado com saldo residual ainda é estoque físico real e precisa
        // entrar no valor total do inventário contábil.
        const relevantProducts = productsForReports.filter(p =>
            filters.categoryId === 'all' || p.category?.id === filters.categoryId
        );

        return relevantProducts.map(p => {
            const pId = p.id;
            const currentQty = p.quantity || 0;

            const entriesAfterEnd = productEntries
                .filter(e => new Date(e.issueDate) > end)
                .flatMap(e => e.items).filter(i => (i.productId?.id || i.productId) === pId)
                .reduce((sum, i) => sum + i.quantity, 0);

            const exitsAfterEnd = orders
                .filter(o => o.status === OrderStatus.Authorized && new Date(o.effectiveDate || o.authorizedAt || o.createdAt) > end)
                .flatMap(o => o.items).filter(i => (i.productId?.id || i.productId) === pId)
                .reduce((sum, i) => sum + i.quantity, 0);

            const finalBalance = currentQty - entriesAfterEnd + exitsAfterEnd;

            const periodEntriesQty = productEntries
                .filter(e => { const d = new Date(e.issueDate); return d >= start && d <= end; })
                .flatMap(e => e.items).filter(i => (i.productId?.id || i.productId) === pId)
                .reduce((sum, i) => sum + i.quantity, 0);

            const periodExitsQty = orders
                .filter(o => { const d = new Date(o.effectiveDate || o.authorizedAt || o.createdAt); return o.status === OrderStatus.Authorized && d >= start && d <= end; })
                .flatMap(o => o.items).filter(i => (i.productId?.id || i.productId) === pId)
                .reduce((sum, i) => sum + i.quantity, 0);

            const initialBalance = finalBalance - periodEntriesQty + periodExitsQty;

            const relevantEntries = productEntries
                .filter(e => new Date(e.issueDate) <= end)
                .flatMap(e => e.items)
                .filter(i => (i.productId?.id || i.productId) === pId);

            const totalInvested = relevantEntries.reduce((acc, i) => acc + (i.quantity * i.price), 0);
            const totalQuantityEntered = relevantEntries.reduce((acc, i) => acc + i.quantity, 0);
            const cost = totalQuantityEntered > 0 ? (totalInvested / totalQuantityEntered) : (p.price || 0);

            const lineTotal = roundToTwo(finalBalance * cost);

            return { id: pId, name: p.name, unit: p.unit, isActive: p.isActive !== false, initialBalance, periodEntriesQty, periodExitsQty, finalBalance, cost, lineTotal };
        }).filter(item => !onlyAvailable || item.finalBalance > 0);
    }, [productsForReports, productEntries, orders, start, end, filters.categoryId, filters.stockFilter]);

    const accountingTotal = useMemo(() => roundToTwo(accountingItems.reduce((sum, i) => sum + i.lineTotal, 0)), [accountingItems]);

    const entriesSummary = useMemo(() => {
        const summaryMap = new Map<string, { name: string; unit: string; qty: number; totalVal: number }>();

        productEntries
            .filter(e => { const d = new Date(e.issueDate); return d >= start && d <= end; })
            .forEach(e => {
                e.items.forEach(item => {
                    const pId = (item.productId?.id || (item.productId as unknown)) as string;
                    const p = productsForReports.find(prod => prod.id === pId);
                    if (!p) return;
                    const existing = summaryMap.get(pId) || { name: p.name, unit: p.unit, qty: 0, totalVal: 0 };
                    existing.qty += item.quantity;
                    existing.totalVal += (item.quantity * item.price);
                    summaryMap.set(pId, existing);
                });
            });

        return Array.from(summaryMap.entries()).map(([id, data]) => ({
            id, name: data.name, unit: data.unit, qty: data.qty, totalVal: data.totalVal,
            avgPrice: data.qty > 0 ? data.totalVal / data.qty : 0,
        }));
    }, [productEntries, productsForReports, start, end]);

    const entriesTotals = useMemo(() => ({
        qty: entriesSummary.reduce((s, d) => s + d.qty, 0),
        val: entriesSummary.reduce((s, d) => s + d.totalVal, 0),
    }), [entriesSummary]);

    const exitsSummary = useMemo(() => {
        interface ExitSummary { name: string; unit: string; sectorName: string; qty: number; totalVal: number; categoryId: string; }
        const summaryMap = new Map<string, ExitSummary>();

        orders
            .filter(o => {
                const d = new Date(o.effectiveDate || o.authorizedAt || o.createdAt);
                const sectorMatch = filters.sectorId === 'all' || (o.sectorId?.id || o.sectorId) === filters.sectorId;
                return o.status === OrderStatus.Authorized && d >= start && d <= end && sectorMatch;
            })
            .forEach(o => {
                const sectorName = o.sectorId?.name || 'N/A';
                o.items.forEach(item => {
                    const pId = (item.productId?.id || (item.productId as unknown)) as string;
                    const p = productsForReports.find(prod => prod.id === pId);
                    if (!p) return;
                    if (filters.categoryId !== 'all' && p.category?.id !== filters.categoryId) return;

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

        return Array.from(summaryMap.entries()).map(([id, data]) => ({
            id, name: data.name, unit: data.unit, sectorName: data.sectorName, qty: data.qty, totalVal: data.totalVal,
            avgCost: data.qty > 0 ? data.totalVal / data.qty : 0,
        }));
    }, [orders, productEntries, productsForReports, start, end, filters.sectorId, filters.categoryId]);

    const exitsTotals = useMemo(() => ({
        qty: exitsSummary.reduce((s, d) => s + d.qty, 0),
        val: roundToTwo(exitsSummary.reduce((s, d) => s + d.totalVal, 0)),
    }), [exitsSummary]);

    const sectorsConsumption = useMemo(() => {
        return sectorsForReports.map(s => {
            const sectorOrders = orders.filter(o =>
                (o.sectorId?.id || o.sectorId) === s.id && o.status === OrderStatus.Authorized &&
                new Date(o.effectiveDate || o.authorizedAt || o.createdAt) >= start && new Date(o.effectiveDate || o.authorizedAt || o.createdAt) <= end
            );

            let sectorTotalValue = 0;
            let totalItems = 0;

            sectorOrders.forEach(o => {
                o.items.forEach(item => {
                    totalItems += item.quantity;
                    const p = productsForReports.find(prod => prod.id === (item.productId?.id || item.productId));
                    const allEntries = productEntries.flatMap(e => e.items).filter(i => (i.productId?.id || i.productId) === p?.id);
                    const totalInvested = allEntries.reduce((acc, i) => acc + (i.quantity * i.price), 0);
                    const totalQty = allEntries.reduce((acc, i) => acc + i.quantity, 0);
                    const cost = totalQty > 0 ? (totalInvested / totalQty) : (p?.price || 0);
                    const itemValue = roundToTwo(item.quantity * cost);
                    sectorTotalValue = roundToTwo(sectorTotalValue + itemValue);
                });
            });

            return { id: s.id, name: s.name, totalItems, sectorTotalValue };
        });
    }, [sectorsForReports, orders, productEntries, productsForReports, start, end]);

    const sectorsGrandTotal = useMemo(() => roundToTwo(sectorsConsumption.reduce((s, d) => s + d.sectorTotalValue, 0)), [sectorsConsumption]);

    const kardexData = useMemo(() => {
        if (filters.productId === 'all') return null;
        const product = productsForReports.find(p => p.id === filters.productId);

        // Saldo anterior derivado do saldo REAL atual do produto (mesma lógica
        // do Inventário Contábil), em vez de somar entradas/saídas desde o
        // início: se alguém já criou um produto com estoque inicial > 0 (sem
        // passar por uma entrada de NF-e), somar do zero dava um saldo errado.
        const currentQty = product?.quantity || 0;
        const entriesFromStartToNow = productEntries
            .filter(e => new Date(e.issueDate) >= start)
            .flatMap(e => e.items).filter(i => (i.productId?.id || i.productId) === product?.id)
            .reduce((sum, i) => sum + i.quantity, 0);
        const exitsFromStartToNow = orders
            .filter(o => o.status === OrderStatus.Authorized && new Date(o.effectiveDate || o.authorizedAt || o.createdAt) >= start)
            .flatMap(o => o.items).filter(i => (i.productId?.id || i.productId) === product?.id)
            .reduce((sum, i) => sum + i.quantity, 0);
        const openingBalance = currentQty - entriesFromStartToNow + exitsFromStartToNow;

        const movements: { date: Date; type: string; doc: string; source: string; in: number; price: number; out: number }[] = [];

        productEntries.filter(e => { const d = new Date(e.issueDate); return d >= start && d <= end; })
            .forEach(e => {
                const item = e.items.find(i => (i.productId?.id || i.productId) === product?.id);
                if (item) movements.push({ date: new Date(e.issueDate), type: "ENTRADA", doc: `NF ${e.invoiceNumber}`, source: e.supplierId?.name || "N/A", in: item.quantity, price: item.price, out: 0 });
            });

        orders.filter(o => { const d = new Date(o.effectiveDate || o.authorizedAt || o.createdAt); return o.status === OrderStatus.Authorized && d >= start && d <= end; })
            .forEach(o => {
                const item = o.items.find(i => (i.productId?.id || i.productId) === product?.id);
                if (item) movements.push({ date: new Date(o.effectiveDate || o.authorizedAt || o.createdAt), type: "SAÍDA", doc: `PED #${o.id.slice(-6).toUpperCase()}`, source: o.sectorId?.name || "N/A", in: 0, price: 0, out: item.quantity });
            });

        movements.sort((a, b) => a.date.getTime() - b.date.getTime());

        let runningBalance = openingBalance;
        const movementRows = movements.map(m => {
            runningBalance = runningBalance + m.in - m.out;
            return { ...m, balance: runningBalance };
        });

        return {
            product,
            openingBalance,
            movementRows,
            totalIn: movements.reduce((s, m) => s + m.in, 0),
            totalOut: movements.reduce((s, m) => s + m.out, 0),
        };
    }, [filters.productId, start, end, productsForReports, productEntries, orders]);

    const patrimonyItems = useMemo(() => {
        return patrimonies
            .filter(p => {
                const pSectorId = typeof p.sector === 'object' ? p.sector.id : p.sector;
                return filters.patrimonySectorId === 'all' || pSectorId === filters.patrimonySectorId;
            })
            .map(p => {
                const sectorName = typeof p.sector === 'object' ? (p.sector as any).name : patrimonySectors.find(s => s.id === (p.sector as any))?.name || 'N/A';
                return {
                    id: p.id,
                    tagNumber: p.tagNumber,
                    name: p.name,
                    sectorName,
                    status: p.status,
                    acquisitionDate: p.acquisitionDate,
                    value: Number(p.value) || 0,
                };
            });
    }, [patrimonies, patrimonySectors, filters.patrimonySectorId]);

    const patrimonyTotal = useMemo(() => patrimonyItems.reduce((sum, p) => sum + p.value, 0), [patrimonyItems]);

    const patrimonyStatusBreakdown = useMemo(() => {
        const counts: Record<string, number> = {};
        patrimonyItems.forEach(p => { counts[p.status] = (counts[p.status] || 0) + 1; });
        const colorByStatus: Record<string, string> = {
            [PatrimonyStatus.Active]: '#34C759',
            [PatrimonyStatus.Inactive]: '#8E8E93',
            [PatrimonyStatus.Maintenance]: '#FF9500',
            [PatrimonyStatus.Discharged]: '#FF3B30',
        };
        return Object.entries(counts).map(([status, value]) => ({ label: status, value, color: colorByStatus[status] || '#8E8E93' }));
    }, [patrimonyItems]);

    // ==========================================================================
    // Exportação (PDF/CSV) — usa os mesmos dados memoizados acima.
    // ==========================================================================

    const exportAccountingInventory = (format: 'pdf' | 'csv') => {
        const headers = ["Cod", "Item", "Unid", "Sald. Ant.", "Entradas", "Saídas", "Sald. Atual", "Custo Méd.", "Total R$"];
        const rows = accountingItems.map(item => [
            item.id.slice(-5).toUpperCase(),
            item.name + (item.isActive ? '' : ' (inativo)'),
            item.unit,
            item.initialBalance,
            item.periodEntriesQty,
            item.periodExitsQty,
            item.finalBalance,
            item.cost.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            item.lineTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        ]);

        const pdfTitle = filters.stockFilter === 'available' ? "Inventário de Estoque Disponível" : "Inventário Geral de Estoque";
        if (format === 'pdf') {
            generatePdf(pdfTitle, `Período: ${filters.startDate} a ${filters.endDate}`, headers, rows, [
                "VALOR TOTAL DO ESTOQUE:",
                formatCurrency(accountingTotal)
            ]);
        } else {
            const csvFooter = Array(headers.length).fill("");
            csvFooter[headers.length - 2] = "VALOR TOTAL DO ESTOQUE:";
            csvFooter[headers.length - 1] = accountingTotal.toFixed(2).replace('.', ',');
            downloadCSV("inventario_estoque", headers, rows, csvFooter);
        }
    };

    const exportKardex = (format: 'pdf' | 'csv') => {
        if (!kardexData) {
            alert("Selecione um produto específico para gerar o Kardex.");
            return;
        }
        const headers = ["Data", "Tipo", "Doc/NF", "Origem/Destino", "Qtd Ent", "Unit. NF", "Qtd Saí", "Saldo"];
        const rows = [
            [filters.startDate, "SALDO INICIAL", "-", "Abertura", 0, "-", 0, kardexData.openingBalance],
            ...kardexData.movementRows.map(m => [
                m.date.toLocaleDateString('pt-BR'), m.type, m.doc, m.source,
                m.in || "-", m.price ? m.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : "-", m.out || "-", m.balance
            ])
        ];

        if (format === 'pdf') {
            generatePdf(`Ficha Kardex: ${kardexData.product?.name}`, `Período: ${filters.startDate} a ${filters.endDate}`, headers, rows);
        } else {
            downloadCSV(`kardex_${kardexData.product?.id}`, headers, rows);
        }
    };

    const exportConsumptionBySector = (format: 'pdf' | 'csv') => {
        const headers = ["Setor", "Qtd Total Itens", "Valor Total Requisitado"];
        const rows = sectorsConsumption.map(s => [s.name, s.totalItems, s.sectorTotalValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })]);

        if (format === 'pdf') {
            generatePdf("Consumo por Setor (Financeiro)", `Período: ${filters.startDate} a ${filters.endDate}`, headers, rows, ["TOTAL GERAL DE CONSUMO:", formatCurrency(sectorsGrandTotal)]);
        } else {
            const csvFooter = ["", "TOTAL GERAL DE CONSUMO:", sectorsGrandTotal.toFixed(2).replace('.', ',')];
            downloadCSV("consumo_setores", headers, rows, csvFooter);
        }
    };

    const exportPatrimony = (format: 'pdf' | 'csv') => {
        const headers = ["Tombamento", "Nome", "Setor", "Status", "Aquisição", "Valor R$"];
        const rows = patrimonyItems.map(p => [
            p.tagNumber, p.name, p.sectorName, p.status,
            new Date(p.acquisitionDate).toLocaleDateString('pt-BR'),
            p.value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })
        ]);

        if (format === 'pdf') {
            generatePdf("Relatório de Patrimônios", "Colégio Americano Batista - Inventário de Bens", headers, rows, ["VALOR TOTAL PATRIMONIAL:", formatCurrency(patrimonyTotal)]);
        } else {
            const csvFooter = ["", "", "", "", "VALOR TOTAL PATRIMONIAL:", patrimonyTotal.toFixed(2).replace('.', ',')];
            downloadCSV("relatorio_patrimonio", headers, rows, csvFooter);
        }
    };

    const exportProductExits = (format: 'pdf' | 'csv') => {
        const headers = ["Produto", "Unid", "Setor", "Qtd Total Saída", "Custo Médio", "Total R$"];
        const rows = exitsSummary.map(d => [
            d.name, d.unit, d.sectorName, d.qty,
            d.avgCost.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            d.totalVal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        ]);

        if (format === 'pdf') {
            generatePdf("Relatório de Saídas de Material", `Período: ${filters.startDate} a ${filters.endDate}`, headers, rows,
                ["TOTAIS NO PERÍODO:", `${exitsTotals.qty} itens | ${formatCurrency(exitsTotals.val)}`]);
        } else {
            const csvFooter = Array(headers.length).fill("");
            csvFooter[headers.length - 2] = "VALOR TOTAL SAÍDAS:";
            csvFooter[headers.length - 1] = exitsTotals.val.toFixed(2).replace('.', ',');
            downloadCSV("saidas_periodo", headers, rows, csvFooter);
        }
    };

    const exportProductEntries = (format: 'pdf' | 'csv') => {
        const headers = ["Produto", "Unid", "Qtd Total Entrada", "Vlr Médio NF", "Total R$"];
        const rows = entriesSummary.map(d => [
            d.name, d.unit, d.qty,
            d.avgPrice.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            d.totalVal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        ]);

        if (format === 'pdf') {
            generatePdf("Relatório de Entradas (Produtos e Valores)", `Período: ${filters.startDate} a ${filters.endDate}`, headers, rows,
                ["TOTAIS NO PERÍODO:", `${entriesTotals.qty} itens | ${formatCurrency(entriesTotals.val)}`]);
        } else {
            const csvFooter = Array(headers.length).fill("");
            csvFooter[headers.length - 2] = "VALOR TOTAL ENTRADAS:";
            csvFooter[headers.length - 1] = entriesTotals.val.toFixed(2).replace('.', ',');
            downloadCSV("entradas_periodo", headers, rows, csvFooter);
        }
    };

    // ==========================================================================
    // Dados para os gráficos em tela (sempre um recorte "Top N" para manter a
    // leitura clara mesmo com centenas de produtos/setores).
    // ==========================================================================

    const accountingChartData = useMemo(() =>
        [...accountingItems].sort((a, b) => b.lineTotal - a.lineTotal).slice(0, 10).map(i => ({ label: i.name, value: roundToTwo(i.lineTotal) })),
        [accountingItems]);

    const entriesChartData = useMemo(() =>
        [...entriesSummary].sort((a, b) => b.totalVal - a.totalVal).slice(0, 10).map(i => ({ label: i.name, value: roundToTwo(i.totalVal) })),
        [entriesSummary]);

    const exitsChartData = useMemo(() =>
        [...exitsSummary].sort((a, b) => b.totalVal - a.totalVal).slice(0, 10).map(i => ({ label: i.name, value: roundToTwo(i.totalVal) })),
        [exitsSummary]);

    const sectorsChartData = useMemo(() =>
        [...sectorsConsumption].sort((a, b) => b.sectorTotalValue - a.sectorTotalValue).slice(0, 10).map(s => ({ label: s.name, value: s.sectorTotalValue })),
        [sectorsConsumption]);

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
                            <SearchableSelect
                                label="Filtrar Categoria"
                                value={filters.categoryId}
                                onChange={v => setFilters({...filters, categoryId: v})}
                                options={[
                                    { value: 'all', label: 'Todas as Categorias' },
                                    ...[...categories].sort((a, b) => a.name.localeCompare(b.name)).map(c => ({ value: c.id, label: c.name })),
                                ]}
                                emptyText="Nenhuma categoria encontrada."
                            />
                        )}

                        {activeTab === 'accounting' && (
                            <Select label="Exibição do Estoque" value={filters.stockFilter} onChange={e => setFilters({...filters, stockFilter: e.target.value as 'available' | 'all'})}>
                                <option value="available">Somente com Estoque Disponível</option>
                                <option value="all">Todo o Estoque (Disponível e Indisponível)</option>
                            </Select>
                        )}

                        {activeTab === 'exits' && (
                            <SearchableSelect
                                label="Filtrar por Setor"
                                value={filters.sectorId}
                                onChange={v => setFilters({...filters, sectorId: v})}
                                options={[
                                    { value: 'all', label: 'Todos os Setores' },
                                    ...[...sectorsForReports].sort((a, b) => a.name.localeCompare(b.name)).map(s => ({ value: s.id, label: `${s.name}${(s as any).isActive === false ? ' (inativo)' : ''}` })),
                                ]}
                                emptyText="Nenhum setor encontrado."
                            />
                        )}

                        {activeTab === 'exits' && (
                            <SearchableSelect
                                label="Filtrar por Categoria"
                                value={filters.categoryId}
                                onChange={v => setFilters({...filters, categoryId: v})}
                                options={[
                                    { value: 'all', label: 'Todas as Categorias' },
                                    ...[...categories].sort((a, b) => a.name.localeCompare(b.name)).map(c => ({ value: c.id, label: c.name })),
                                ]}
                                emptyText="Nenhuma categoria encontrada."
                            />
                        )}

                        {activeTab === 'kardex' && (
                            <SearchableSelect
                                label="Selecionar Produto"
                                value={filters.productId}
                                onChange={v => setFilters({...filters, productId: v})}
                                options={[
                                    { value: 'all', label: 'Selecione para detalhar...' },
                                    ...[...productsForReports].sort((a, b) => a.name.localeCompare(b.name)).map(p => ({ value: p.id, label: `${p.name}${p.isActive === false ? ' (inativo)' : ''}` })),
                                ]}
                                emptyText="Nenhum produto encontrado."
                            />
                        )}

                        {activeTab === 'patrimony' && (
                            <SearchableSelect
                                label="Filtrar por Setor Específico"
                                value={filters.patrimonySectorId}
                                onChange={v => setFilters({...filters, patrimonySectorId: v})}
                                options={[
                                    { value: 'all', label: 'Todos os Setores Específicos' },
                                    ...[...patrimonySectors].sort((a, b) => a.name.localeCompare(b.name)).map(s => ({ value: s.id, label: s.name })),
                                ]}
                                emptyText="Nenhum setor encontrado."
                            />
                        )}
                    </div>

                    <div className="flex gap-2 justify-end border-t pt-4">
                        <Button variant="secondary" onClick={() => {
                            if (activeTab === 'accounting') exportAccountingInventory('csv');
                            if (activeTab === 'entries') exportProductEntries('csv');
                            if (activeTab === 'exits') exportProductExits('csv');
                            if (activeTab === 'kardex') exportKardex('csv');
                            if (activeTab === 'sectors') exportConsumptionBySector('csv');
                            if (activeTab === 'patrimony') exportPatrimony('csv');
                        }}>
                            Exportar Excel (CSV)
                        </Button>
                        <Button onClick={() => {
                            if (activeTab === 'accounting') exportAccountingInventory('pdf');
                            if (activeTab === 'entries') exportProductEntries('pdf');
                            if (activeTab === 'exits') exportProductExits('pdf');
                            if (activeTab === 'kardex') exportKardex('pdf');
                            if (activeTab === 'sectors') exportConsumptionBySector('pdf');
                            if (activeTab === 'patrimony') exportPatrimony('pdf');
                        }}>
                            Gerar Relatório (PDF)
                        </Button>
                    </div>

                    {/* ================= Pré-visualização em tela: Inventário Contábil ================= */}
                    {activeTab === 'accounting' && (
                        <div className="space-y-5">
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                                <Card className="p-6 lg:col-span-1 flex flex-col justify-center">
                                    <p className="text-[12px] font-medium text-gray-500 uppercase tracking-wide">Valor Total do Estoque</p>
                                    <p className="text-[26px] font-bold text-gray-900 mt-1">{formatCurrency(accountingTotal)}</p>
                                    <p className="text-[12px] text-gray-500 mt-1">{accountingItems.length} produto(s) no recorte atual</p>
                                </Card>
                                <div className="lg:col-span-2">
                                    <BarChart title="Top 10 Produtos por Valor em Estoque" data={accountingChartData} emptyText="Nenhum produto no recorte selecionado." />
                                </div>
                            </div>
                            <ReportPreviewTable
                                headers={["Item", "Unid", "Saldo Atual", "Custo Médio", "Total R$"]}
                                rows={[...accountingItems].sort((a, b) => b.lineTotal - a.lineTotal).slice(0, PREVIEW_ROW_LIMIT).map(i => [
                                    i.name + (i.isActive ? '' : ' (inativo)'), i.unit, i.finalBalance,
                                    formatCurrency(i.cost), formatCurrency(i.lineTotal)
                                ])}
                                totalCount={accountingItems.length}
                            />
                        </div>
                    )}

                    {/* ================= Pré-visualização em tela: Entradas ================= */}
                    {activeTab === 'entries' && (
                        <div className="space-y-5">
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                                <Card className="p-6 lg:col-span-1 flex flex-col justify-center">
                                    <p className="text-[12px] font-medium text-gray-500 uppercase tracking-wide">Total Entrado no Período</p>
                                    <p className="text-[26px] font-bold text-gray-900 mt-1">{formatCurrency(entriesTotals.val)}</p>
                                    <p className="text-[12px] text-gray-500 mt-1">{entriesTotals.qty} unidade(s) em {entriesSummary.length} produto(s)</p>
                                </Card>
                                <div className="lg:col-span-2">
                                    <BarChart title="Top 10 Produtos por Valor de Entrada" data={entriesChartData} emptyText="Nenhuma entrada no período selecionado." />
                                </div>
                            </div>
                            <ReportPreviewTable
                                headers={["Produto", "Unid", "Qtd Entrada", "Vlr Médio", "Total R$"]}
                                rows={[...entriesSummary].sort((a, b) => b.totalVal - a.totalVal).slice(0, PREVIEW_ROW_LIMIT).map(d => [
                                    d.name, d.unit, d.qty, formatCurrency(d.avgPrice), formatCurrency(d.totalVal)
                                ])}
                                totalCount={entriesSummary.length}
                            />
                        </div>
                    )}

                    {/* ================= Pré-visualização em tela: Saídas ================= */}
                    {activeTab === 'exits' && (
                        <div className="space-y-5">
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                                <Card className="p-6 lg:col-span-1 flex flex-col justify-center">
                                    <p className="text-[12px] font-medium text-gray-500 uppercase tracking-wide">Total Consumido no Período</p>
                                    <p className="text-[26px] font-bold text-gray-900 mt-1">{formatCurrency(exitsTotals.val)}</p>
                                    <p className="text-[12px] text-gray-500 mt-1">{exitsTotals.qty} unidade(s) em {exitsSummary.length} registro(s)</p>
                                </Card>
                                <div className="lg:col-span-2">
                                    <BarChart title="Top 10 Produtos por Valor de Saída" data={exitsChartData} emptyText="Nenhuma saída no período selecionado." />
                                </div>
                            </div>
                            <ReportPreviewTable
                                headers={["Produto", "Setor", "Qtd Saída", "Custo Médio", "Total R$"]}
                                rows={[...exitsSummary].sort((a, b) => b.totalVal - a.totalVal).slice(0, PREVIEW_ROW_LIMIT).map(d => [
                                    d.name, d.sectorName, d.qty, formatCurrency(d.avgCost), formatCurrency(d.totalVal)
                                ])}
                                totalCount={exitsSummary.length}
                            />
                        </div>
                    )}

                    {/* ================= Pré-visualização em tela: Kardex ================= */}
                    {activeTab === 'kardex' && (
                        kardexData ? (
                            <div className="space-y-5">
                                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                                    <Card className="p-6 lg:col-span-1 flex flex-col justify-center">
                                        <p className="text-[12px] font-medium text-gray-500 uppercase tracking-wide">Saldo Inicial (Abertura)</p>
                                        <p className="text-[26px] font-bold text-gray-900 mt-1">{kardexData.openingBalance}</p>
                                        <p className="text-[12px] text-gray-500 mt-1">{kardexData.movementRows.length} movimentação(ões) no período</p>
                                    </Card>
                                    <div className="lg:col-span-2">
                                        <BarChart
                                            title={`Entradas x Saídas — ${kardexData.product?.name || ''}`}
                                            data={[{ label: 'Entradas', value: kardexData.totalIn }, { label: 'Saídas', value: kardexData.totalOut }]}
                                            emptyText="Nenhuma movimentação no período selecionado."
                                        />
                                    </div>
                                </div>
                                <ReportPreviewTable
                                    headers={["Data", "Tipo", "Doc/NF", "Origem/Destino", "Qtd Ent", "Qtd Saí", "Saldo"]}
                                    rows={[
                                        [filters.startDate, "SALDO INICIAL", "-", "Abertura", 0, 0, kardexData.openingBalance],
                                        ...kardexData.movementRows.slice(0, 50).map(m => [
                                            m.date.toLocaleDateString('pt-BR'), m.type, m.doc, m.source, m.in || '-', m.out || '-', m.balance
                                        ])
                                    ]}
                                    totalCount={kardexData.movementRows.length + 1}
                                />
                            </div>
                        ) : (
                            <div className="p-8 text-center text-gray-500 text-[14px] bg-apple-bg/50 rounded-xl">
                                Selecione um produto acima para ver o rastreio de movimentações (Kardex).
                            </div>
                        )
                    )}

                    {/* ================= Pré-visualização em tela: Consumo por Setor ================= */}
                    {activeTab === 'sectors' && (
                        <div className="space-y-5">
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                                <Card className="p-6 lg:col-span-1 flex flex-col justify-center">
                                    <p className="text-[12px] font-medium text-gray-500 uppercase tracking-wide">Consumo Total no Período</p>
                                    <p className="text-[26px] font-bold text-gray-900 mt-1">{formatCurrency(sectorsGrandTotal)}</p>
                                    <p className="text-[12px] text-gray-500 mt-1">{sectorsConsumption.length} setor(es)</p>
                                </Card>
                                <div className="lg:col-span-2">
                                    <BarChart title="Consumo por Setor (Top 10)" data={sectorsChartData} emptyText="Nenhum consumo no período selecionado." />
                                </div>
                            </div>
                            <ReportPreviewTable
                                headers={["Setor", "Qtd Total Itens", "Valor Total Requisitado"]}
                                rows={[...sectorsConsumption].sort((a, b) => b.sectorTotalValue - a.sectorTotalValue).slice(0, PREVIEW_ROW_LIMIT).map(s => [
                                    s.name, s.totalItems, formatCurrency(s.sectorTotalValue)
                                ])}
                                totalCount={sectorsConsumption.length}
                            />
                        </div>
                    )}

                    {/* ================= Pré-visualização em tela: Patrimônios ================= */}
                    {activeTab === 'patrimony' && (
                        <div className="space-y-5">
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                                <Card className="p-6 lg:col-span-1 flex flex-col justify-center">
                                    <p className="text-[12px] font-medium text-gray-500 uppercase tracking-wide">Valor Total Patrimonial</p>
                                    <p className="text-[26px] font-bold text-gray-900 mt-1">{formatCurrency(patrimonyTotal)}</p>
                                    <p className="text-[12px] text-gray-500 mt-1">{patrimonyItems.length} bem(ns)</p>
                                </Card>
                                <div className="lg:col-span-2">
                                    <PieChart title="Distribuição por Status" data={patrimonyStatusBreakdown} />
                                </div>
                            </div>
                            <ReportPreviewTable
                                headers={["Tombamento", "Nome", "Setor", "Status", "Valor R$"]}
                                rows={[...patrimonyItems].sort((a, b) => b.value - a.value).slice(0, PREVIEW_ROW_LIMIT).map(p => [
                                    p.tagNumber, p.name, p.sectorName, p.status, formatCurrency(p.value)
                                ])}
                                totalCount={patrimonyItems.length}
                            />
                        </div>
                    )}

                    <div className="bg-apple-blue/10 p-4 rounded border border-blue-200 text-[12px] text-blue-800 leading-relaxed">
                        <p className="font-bold mb-1">Cálculo de Precisão Financeira:</p>
                        <ul className="list-disc ml-4 space-y-1">
                            <li><strong>Arredondamento:</strong> Somatória corrigida por linha para evitar erros de centavos (Ponto Flutuante).</li>
                            <li><strong>Consistência:</strong> A pré-visualização em tela, o PDF e o Excel usam exatamente o mesmo cálculo.</li>
                            <li><strong>Itens desativados:</strong> Produtos/setores desativados com saldo ou histórico continuam aparecendo nos relatórios (marcados como "inativo").</li>
                        </ul>
                    </div>
                </div>
            </Card>
        </div>
    );
};

const ReportPreviewTable: React.FC<{ headers: string[]; rows: (string | number)[][]; totalCount: number }> = ({ headers, rows, totalCount }) => {
    if (rows.length === 0) {
        return (
            <div className="p-8 text-center text-gray-500 text-[14px] bg-apple-bg/50 rounded-xl">
                Nenhum registro encontrado para os filtros selecionados.
            </div>
        );
    }

    return (
        <Card className="overflow-hidden">
            <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-apple-separator/50">
                    <thead className="bg-apple-bg/50">
                        <tr>
                            {headers.map(h => (
                                <th key={h} className="px-4 py-2.5 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">{h}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-apple-separator/30">
                        {rows.map((row, i) => (
                            <tr key={i} className="hover:bg-apple-hover/50">
                                {row.map((cell, j) => (
                                    <td key={j} className="px-4 py-2 text-[13px] text-gray-800 whitespace-nowrap">{cell}</td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {totalCount > rows.length && (
                <div className="px-4 py-2.5 bg-apple-bg/50 text-[12px] text-gray-500 border-t">
                    Mostrando {rows.length} de {totalCount} registros. Exporte o PDF/CSV para ver a lista completa.
                </div>
            )}
        </Card>
    );
};

export default Reports;
