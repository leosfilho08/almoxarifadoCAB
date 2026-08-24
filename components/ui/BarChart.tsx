import React from 'react';
import { Card } from './Card';

interface BarChartProps {
    title: string;
    data: { label: string; value: number }[];
    emptyText: string;
    // Formata o valor exibido ao lado da barra (ex: moeda). O `value` numérico
    // continua sendo usado para calcular a largura da barra normalmente.
    formatValue?: (value: number) => string;
}

export const BarChart: React.FC<BarChartProps> = ({ title, data, emptyText, formatValue }) => {
    if (!data || data.length === 0) {
        return (
             <Card className="p-6">
                <h3 className="text-[15px] font-semibold text-apple-text mb-4">{title}</h3>
                <div className="flex items-center justify-center h-40 text-apple-secondary text-[14px]">
                    {emptyText}
                </div>
            </Card>
        )
    }

    const maxValue = Math.max(...data.map(item => item.value), 0);
    const displayValue = formatValue || ((v: number) => String(v));

    return (
        <Card className="p-6">
            <h3 className="text-[15px] font-semibold text-apple-text mb-6">{title}</h3>
            <div className="space-y-4">
                {data.map(item => (
                    <div key={item.label} className="flex items-center gap-3 text-[13px]">
                        <div className="w-24 text-apple-secondary truncate flex-shrink-0" title={item.label}>{item.label}</div>
                        <div className="flex-1 flex items-center gap-2">
                            <div className="w-full bg-apple-bg rounded-md h-3.5 overflow-hidden">
                                <div
                                    className="bg-apple-blue h-3.5 rounded-md transition-all duration-500"
                                    style={{ width: `${maxValue > 0 ? (item.value / maxValue) * 100 : 0}%` }}
                                />
                            </div>
                            <span className="font-semibold text-apple-text text-right flex-shrink-0 whitespace-nowrap">{displayValue(item.value)}</span>
                        </div>
                    </div>
                ))}
            </div>
        </Card>
    );
};