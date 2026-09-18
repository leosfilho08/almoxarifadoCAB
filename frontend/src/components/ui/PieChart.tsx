import React from 'react';
import { Card, CardHeader } from './Card';

interface PieChartProps { title: string; data: { label: string; value: number; color: string }[]; }

export const PieChart: React.FC<PieChartProps> = ({ title, data }) => {
    const total = data.reduce((acc, i) => acc + i.value, 0);
    let acc = 0;
    const gradient = data.map((i) => { const p = total ? (i.value / total) * 100 : 0; const g = `${i.color} ${acc}% ${acc + p}%`; acc += p; return g; }).join(', ');
    return (
        <Card>
            <CardHeader title={title} />
            {total === 0 ? (
                <div className="p-6 flex items-center justify-center h-48 text-sm text-gray-500">Nenhum dado para exibir.</div>
            ) : (
                <div className="p-5 flex flex-col sm:flex-row items-center gap-6">
                    <div className="relative w-36 h-36 rounded-full shrink-0" style={{ background: `conic-gradient(${gradient})` }} role="img" aria-label={title}>
                        <div className="absolute inset-5 rounded-full bg-white flex flex-col items-center justify-center">
                            <span className="text-2xl font-black text-gray-900">{total}</span>
                            <span className="text-[10px] uppercase tracking-wider text-gray-500">total</span>
                        </div>
                    </div>
                    <div className="flex-1 w-full space-y-2">
                        {data.map((i) => (
                            <div key={i.label} className="flex items-center justify-between text-sm">
                                <span className="flex items-center gap-2 text-gray-700"><span className="w-3 h-3 rounded-full" style={{ backgroundColor: i.color }} />{i.label}</span>
                                <span className="font-bold text-gray-900">{i.value} <span className="text-xs font-normal text-gray-500">({Math.round((i.value / total) * 100)}%)</span></span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </Card>
    );
};
