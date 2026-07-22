import React from 'react';
import { Card } from './Card';

interface PieChartProps {
    title: string;
    data: { label: string; value: number; color: string }[];
}

export const PieChart: React.FC<PieChartProps> = ({ title, data }) => {
    const total = data.reduce((acc, item) => acc + item.value, 0);
    if (total === 0) {
        return (
            <Card className="p-6">
                <h3 className="text-[15px] font-semibold text-apple-text mb-4">{title}</h3>
                <div className="flex items-center justify-center h-40 text-apple-secondary text-[14px]">
                    Nenhum dado para exibir.
                </div>
            </Card>
        );
    }

    let accumulatedPercentage = 0;
    const gradients = data.map(item => {
        const percentage = (item.value / total) * 100;
        const gradient = `${item.color} ${accumulatedPercentage}% ${accumulatedPercentage + percentage}%`;
        accumulatedPercentage += percentage;
        return gradient;
    });

    return (
        <Card className="p-6">
            <h3 className="text-[15px] font-semibold text-apple-text mb-6">{title}</h3>
            <div className="flex flex-col md:flex-row items-center gap-8">
                <div 
                    className="w-28 h-28 rounded-full shadow-inner" 
                    style={{ background: `conic-gradient(${gradients.join(', ')})` }}
                    role="img"
                    aria-label={`Gráfico de pizza: ${title}`}
                ></div>
                <div className="flex-1 space-y-3">
                    {data.map(item => (
                        <div key={item.label} className="flex items-center text-[13px]">
                            <span className="w-2.5 h-2.5 rounded-full mr-2.5 flex-shrink-0" style={{ backgroundColor: item.color }}></span>
                            <span className="text-apple-secondary flex-1">{item.label}</span>
                            <span className="font-semibold text-apple-text ml-2">{item.value}</span>
                        </div>
                    ))}
                </div>
            </div>
        </Card>
    );
};