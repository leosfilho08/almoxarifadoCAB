/** Lê o backup (.json) do "Mapa de climatização" e monta o conteúdo do relatório de um mês. */
import { serviceType } from './serviceTypes';
import { buildPlans } from './floorPlan';
import type { ServiceChecklist, ServiceItem, ServicePending } from './api';

const CURTO: Record<string, string> = { parede: 'Parede', teto: 'Piso-teto', cassete: 'Cassete', janela: 'Janela', outro: 'Outro' };

export interface MapData { floors: any[]; rooms: any[]; units: any[]; logs: any[] }

export const parseMapBackup = (text: string): MapData => {
    const j = JSON.parse(text);
    const d = j?.data || j;
    if (!d || !['floors', 'rooms', 'units', 'logs'].every((k) => Array.isArray(d[k]))) throw new Error('Este arquivo não é um backup do mapa de climatização.');
    return d;
};

/** Meses (AAAA-MM) que têm manutenção registrada, do mais recente para o mais antigo. */
export const mapMonths = (d: MapData) => [...new Set(d.logs.map((l) => String(l.date || '').slice(0, 7)).filter(Boolean))].sort().reverse();

export const importClimate = (d: MapData, month: string) => {
    const unit = new Map(d.units.map((u) => [u.id, u]));
    const room = new Map(d.rooms.map((r) => [r.id, r.name]));
    const floor = new Map(d.floors.map((f) => [f.id, f.name]));
    const where = (u: any) => [room.get(u.room) || 'Sem dependência', floor.get(u.floor)].filter(Boolean).join(' · ');
    const logs = d.logs.filter((l) => String(l.date || '').startsWith(month) && unit.has(l.unit))
        .sort((a, b) => a.date.localeCompare(b.date) || String(unit.get(a.unit).tag).localeCompare(String(unit.get(b.unit).tag), 'pt-BR', { numeric: true }));

    const items: ServiceItem[] = logs.map((l) => {
        const u = unit.get(l.unit);
        return {
            date: l.date, identification: u.tag || '', location: where(u),
            description: [u.brand || 'Daikin', CURTO[u.type] || 'Outro', u.btu ? `${Number(u.btu).toLocaleString('pt-BR')} BTU/h` : '', u.model].filter(Boolean).join(' · '),
            service: `${l.kind || 'Manutenção'}${l.checks?.length ? `: ${l.checks.join('; ')}` : ''}`, result: '', note: l.note || '',
        };
    });
    // só marca "Conforme" o que foi feito em TODOS os atendimentos; o resto fica para conferir
    const checklist: ServiceChecklist[] = serviceType('climatizacao').checklist.map((item) => {
        const feitos = logs.filter((l) => l.checks?.includes(item)).length;
        return { item, result: logs.length && feitos === logs.length ? 'Conforme' : '', note: feitos && feitos < logs.length ? `Feito em ${feitos} de ${logs.length} atendimentos` : '' };
    });
    const atendidos = new Set(logs.map((l) => l.unit));
    const faltaram = d.units.filter((u) => !atendidos.has(u.id));
    const pendings: ServicePending[] = faltaram.length
        ? [{ description: `Sem atendimento no mês: ${faltaram.map((u) => `${u.tag} (${room.get(u.room) || 'sem dependência'})`).join(', ')}`.slice(0, 500), priority: 'Média', deadline: '' }]
        : [];
    const porTipo = logs.reduce<Record<string, number>>((s, l) => { s[l.kind || 'Manutenção'] = (s[l.kind || 'Manutenção'] || 0) + 1; return s; }, {});
    return {
        plans: buildPlans(d, month), items, checklist, pendings, total: d.units.length, served: atendidos.size,
        serviceDate: logs.length ? logs[logs.length - 1].date : '',
        technician: [...new Set(logs.map((l) => String(l.tech || '').trim()).filter(Boolean))].join(', '),
        cost: Math.round(logs.reduce((s, l) => s + (Number(l.cost) || 0), 0) * 100) / 100,
        summary: logs.length ? `${logs.length} manutenção(ões) em ${atendidos.size} de ${d.units.length} aparelhos (${Object.entries(porTipo).map(([k, n]) => `${n} ${k.toLowerCase()}`).join(', ')}).` : '',
    };
};
