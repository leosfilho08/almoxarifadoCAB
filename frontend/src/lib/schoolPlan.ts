/** Planta do colégio (mesmo croqui do Mapa de climatização) e a ligação entre o "Local" digitado e a sala. */
import type { ServicePlan } from './api';

const s = (name: string, x: number, y: number, w: number, h: number, kind = 'sala') => ({ name, x, y, w, h, kind });

export const SCHOOL_FLOORS = [
    { name: 'Térreo', rooms: [
        s('Circulação', 30, 235, 955, 45, 'circ'),
        s('Sala 3º ano E.F.', 30, 40, 155, 195),
        s('Sala 2º período E.I.', 190, 50, 260, 185),
        s('Shaft', 450, 95, 45, 25, 'apoio'),
        s('Fosso do elevador', 450, 120, 45, 115, 'apoio'),
        s('Escada (sobe)', 495, 95, 130, 160, 'apoio'),
        s('I.S. fem.', 630, 95, 105, 85, 'apoio'),
        s('I.S. masc.', 630, 175, 105, 75, 'apoio'),
        s('Sala Maternal 1', 750, 80, 200, 165),
        s('Sala Maternal 3', 950, 40, 180, 175),
        s('Coordenação infantil', 985, 215, 140, 65),
        s('Sala 2º ano E.F.', 30, 285, 155, 200),
        s('Sala 1º ano E.F.', 190, 285, 235, 135),
        s('Atendimento 2', 425, 285, 80, 60),
        s('Atendimento 1', 425, 345, 80, 75),
        s('Recepção', 505, 285, 120, 135),
        s('Secretaria / Setor financeiro', 630, 285, 90, 135),
        s('Sala Maternal 2', 725, 285, 225, 135),
        s('Sala 1º período E.I.', 950, 285, 180, 200)] },
    { name: '1º andar', rooms: [
        s('Circulação', 185, 210, 765, 65, 'circ'),
        s('Sala 4º ano', 30, 40, 155, 205),
        s('Sala 5º ano', 30, 260, 155, 200),
        s('Sala dos professores', 190, 100, 165, 150),
        s('DML', 395, 100, 45, 40, 'apoio'),
        s('I.S. PCD', 395, 145, 45, 45, 'apoio'),
        s('Shaft', 455, 100, 55, 30, 'apoio'),
        s('Fosso do elevador', 455, 130, 55, 60, 'apoio'),
        s('Patamar', 510, 100, 120, 35, 'apoio'),
        s('Escada (desce)', 510, 135, 120, 75, 'apoio'),
        s('I.S. masc.', 630, 100, 65, 80, 'apoio'),
        s('I.S. fem.', 695, 100, 70, 80, 'apoio'),
        s('Direção', 765, 105, 105, 145),
        s('Coordenação 1', 875, 100, 75, 60),
        s('Coordenação 2', 875, 160, 75, 85),
        s('Sala 1º ano E.M.', 950, 40, 180, 210),
        s('Sala 6º ano', 190, 275, 210, 135),
        s('Sala 7º ano', 405, 275, 215, 135),
        s('Biblioteca', 625, 275, 100, 135),
        s('Sala 8º ano', 725, 275, 225, 135),
        s('Sala 9º ano', 950, 260, 180, 200)] },
];

const limpo = (t: string) => t.replace(/[ºª°]/g, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Sala citada no local ("sala 4", "Recepção · Térreo"). Devolve null se não achar ou se servir para mais de uma. */
export const findRoom = (location: string): { floor: number; room: number } | null => {
    const [nome, andar = ''] = String(location || '').split('·');
    const q = limpo(nome);
    if (!q) return null;
    const palavras = q.split(' ');
    const salas = SCHOOL_FLOORS.flatMap((f, floor) => (!andar.trim() || limpo(andar) === limpo(f.name) ? f.rooms.map((r, room) => ({ floor, room, nome: limpo(r.name) })) : []));
    const iguais = salas.filter((x) => x.nome === q);
    const achadas = iguais.length ? iguais : salas.filter((x) => palavras.every((p) => x.nome.split(' ').includes(p)));
    return achadas.length === 1 ? { floor: achadas[0].floor, room: achadas[0].room } : null;
};

export const roomLabel = (floor: number, room: number) => `${SCHOOL_FLOORS[floor].rooms[room].name} · ${SCHOOL_FLOORS[floor].name}`;

/** Planta com as salas dos itens marcadas; `unknown` são os locais que não bateram com nenhuma sala. */
export const schoolPlans = (items: { location?: string }[]) => {
    const feitas = new Set<string>();
    const unknown: string[] = [];
    for (const i of items) {
        const r = findRoom(i.location || '');
        if (r) feitas.add(`${r.floor}:${r.room}`); else if (i.location?.trim()) unknown.push(i.location.trim());
    }
    const plans: ServicePlan[] = SCHOOL_FLOORS.map((f, floor) => ({
        name: f.name, w: 1160, h: 520, units: [],
        rooms: f.rooms.map((r, room) => ({ ...r, id: `${floor}:${room}`, done: feitas.has(`${floor}:${room}`) })),
    }));
    return { plans, unknown: [...new Set(unknown)], served: feitas.size };
};
