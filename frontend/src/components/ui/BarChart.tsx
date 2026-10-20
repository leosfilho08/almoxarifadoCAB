import React from 'react';
import { Card, CardHeader } from './Card';

interface BarChartProps {
    title: string; subtitle?: string; data: { label: string; value: number; hint?: string }[]; emptyText: string; color?: string; unit?: string;
    /** Formata o valor exibido (ex.: moeda) */
    format?: (v: number) => string;
}

export const BarChart: React.FC<BarChartProps> = ({ title, subtitle, data, emptyText, color = 'bg-primary-500', unit, format }) => {
    const max = Math.max(...data.map((d) => d.value), 0);
    return (
        <Card>
            <CardHeader title={title} subtitle={subtitle} />
            {!data.length ? (
                <div className="p-6 flex items-center justify-center h-48 text-sm text-gray-500">{emptyText}</div>
            ) : (
                <ul className="p-5 space-y-3">
                    {data.map((item) => (
                        <li key={item.label} className="text-sm" title={item.hint || item.label}>
                            <div className="flex justify-between gap-2 mb-1">
                                <span className="min-w-0 truncate text-gray-700">{item.label}{item.hint && <span className="ml-1.5 text-xs text-gray-600">· {item.hint}</span>}</span>
                                <span className="font-bold text-gray-900 whitespace-nowrap">{format ? format(item.value) : item.value.toLocaleString('pt-BR')}{unit ? ` ${unit}` : ''}</span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-gray-100">
                                <div className={`h-2 rounded-full ${color}`} style={{ width: `${max ? Math.max(3, (item.value / max) * 100) : 0}%` }} />
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </Card>
    );
};
