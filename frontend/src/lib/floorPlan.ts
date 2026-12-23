/** Planta do mapa de climatização dentro do relatório: recorte do mês e desenho em SVG (tela e impressão). */
import { escapeHtml as esc } from './print';
import type { ServicePlan } from './api';
import type { MapData } from './serviceImport';

export const buildPlans = (d: MapData, month: string): ServicePlan[] => {
    const atendidos = new Set(d.logs.filter((l) => String(l.date || '').startsWith(month)).map((l) => l.unit));
    return d.floors.map((f) => ({
        name: String(f.name || ''), w: Number(f.cw) || 1160, h: Number(f.ch) || 600,
        rooms: d.rooms.filter((r) => r.floor === f.id).map((r) => ({ name: String(r.name || ''), kind: String(r.kind || 'sala'), x: Number(r.x) || 0, y: Number(r.y) || 0, w: Number(r.w) || 0, h: Number(r.h) || 0, dx: Number(r.ld?.dx) || 0, dy: Number(r.ld?.dy) || 0 })),
        units: d.units.filter((u) => u.floor === f.id).map((u) => ({ tag: String(u.tag || ''), x: Number(u.x) || 0, y: Number(u.y) || 0, done: atendidos.has(u.id) })),
    })).filter((p) => p.units.length);
};

const linhas = (texto: string, max: number) => texto.split(' ').reduce<string[]>((ls, p) => {
    const ultima = ls[ls.length - 1];
    if (ultima && `${ultima} ${p}`.length <= max) ls[ls.length - 1] = `${ultima} ${p}`; else ls.push(p);
    return ls;
}, []);

const n = (v: number) => Number(v) || 0;

/** Cores fixas sobre fundo branco: sai igual no tema claro, no escuro e no papel. */
export const planSvg = (p: ServicePlan) => {
    const salas = p.rooms.map((r) => {
        const fundo = r.done ? '#BFE8CF' : r.kind === 'circ' ? '#FDF1DD' : r.kind === 'apoio' ? '#E4EAF2' : '#F8FAFC';
        const fs = r.w < 62 || r.h < 40 ? 9 : r.w < 100 || r.h < 80 ? 10.5 : 12.5;
        const ls = linhas(r.name, Math.max(6, Math.floor((r.w - 8) / (fs * 0.56))));
        const cx = n(r.x) + n(r.w) / 2 + n(r.dx || 0);
        const y0 = r.kind === 'circ' ? n(r.y) + 20 : n(r.y) + n(r.h) / 2 - (ls.length * (fs + 2.5)) / 2 + fs;
        const y = y0 + n(r.dy || 0);
        return `<g${r.id ? ` data-room="${esc(r.id)}" tabindex="0" role="button" aria-pressed="${!!r.done}" style="cursor:pointer"` : ''}><rect x="${n(r.x)}" y="${n(r.y)}" width="${n(r.w)}" height="${n(r.h)}" fill="${fundo}" stroke="${r.done ? '#1C8F4F' : '#2A3A52'}" stroke-width="${r.done ? 4 : 2}"/>`
            + `<text text-anchor="middle" font-size="${fs}" font-weight="600" fill="#142238">${ls.map((l, i) => `<tspan x="${cx}" y="${y + i * (fs + 2.5)}">${esc(l)}</tspan>`).join('')}</text>`
            + (r.done ? `<g transform="translate(${n(r.x) + n(r.w) - 14} ${n(r.y) + 14})"><circle r="10" fill="#1C8F4F"/><path d="M-4 0l3 4 6-7" fill="none" stroke="#fff" stroke-width="2.5"/></g>` : '') + '</g>';
    }).join('');
    const aparelhos = p.units.map((u) => `<g transform="translate(${n(u.x)} ${n(u.y)})">`
        + (u.done
            ? '<circle r="14" fill="#1C8F4F" stroke="#fff" stroke-width="2"/><path d="M-6 0l4 5 8-9" fill="none" stroke="#fff" stroke-width="3"/>'
            : '<circle r="14" fill="#fff" stroke="#D0312D" stroke-width="4"/><text text-anchor="middle" y="6" font-size="17" font-weight="700" fill="#D0312D">!</text>')
        + `<text y="29" text-anchor="middle" font-size="12" font-weight="700" fill="#142238" stroke="#fff" stroke-width="3.5" paint-order="stroke">${esc(u.tag)}</text></g>`).join('');
    return `<svg viewBox="0 0 ${n(p.w)} ${n(p.h)}" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Planta ${esc(p.name)}" style="display:block;background:#fff;font-family:Arial,sans-serif">${salas}${aparelhos}</svg>`;
};

export const planSummary = (p: ServicePlan) => {
    const ok = p.units.filter((u) => u.done).length;
    return `${p.name}: ${ok} atendido(s) e ${p.units.length - ok} sem atendimento`;
};
