import React from 'react';
import { Card, CardHeader } from './Card';

interface BarChartProps { title: string; data: { label: string; value: number; hint?: string }[]; emptyText: string; color?: string; unit?: string; }

export const BarChart: React.FC<BarChartProps> = ({ title, data, emptyText, color = 'bg-primary-500', unit }) => {
    const max = Math.max(...data.map((d) => d.value), 0);
    return (
        <Card>
            <CardHeader title={title} />
            {!data.length ? (
                <div className="p-6 flex items-center justify-center h-48 text-sm text-gray-500">{emptyText}</div>
            ) : (
                <div className="p-5 space-y-3">
                    {data.map((item) => (
                        <div key={item.label} className="text-sm" title={item.hint || item.label}>
                            <div className="flex justify-between gap-2 mb-1">
                                <span className="truncate text-gray-700">{item.label}</span>
                                <span className="font-bold text-gray-900 whitespace-nowrap">{item.value.toLocaleString('pt-BR')}{unit ? ` ${unit}` : ''}</span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-gray-100">
                                <div className={`h-2 rounded-full ${color}`} style={{ width: `${max ? Math.max(3, (item.value / max) * 100) : 0}%` }} />
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </Card>
    );
};
