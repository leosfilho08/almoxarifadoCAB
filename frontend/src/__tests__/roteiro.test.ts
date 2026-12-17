import { describe, it, expect } from 'vitest';
import { linksGoogleMaps, linkWaze, linkMapaEmbutido, ordenarParadas, roteiroEmTexto, lerCoordenada, lugar, linkGoogleMapsLugar, MAX_PARADAS_POR_LINK, Parada } from '../lib/roteiro';

const origem = { endereco: 'Rua Dom Bosco, 1308, Boa Vista, Recife - PE' };
const loja = (n: number, extra: Partial<Parada> = {}): Parada => ({ id: `s${n}`, nome: `Loja ${n}`, endereco: `Rua ${n}, ${n}, Recife - PE`, ...extra });

describe('roteiro de compras', () => {
    it('Google Maps: origem, destino final, paradas separadas por | e volta ao colégio', () => {
        const [t] = linksGoogleMaps(origem, [loja(1), loja(2), loja(3)]);
        const u = new URL(t.url);
        expect(u.origin + u.pathname).toBe('https://www.google.com/maps/dir/');
        expect(u.searchParams.get('origin')).toBe(origem.endereco);
        expect(u.searchParams.get('destination')).toBe(origem.endereco);                  // voltar = true
        expect(u.searchParams.get('waypoints')).toBe('Rua 1, 1, Recife - PE|Rua 2, 2, Recife - PE|Rua 3, 3, Recife - PE');
        expect(t.url).toContain('%7C');
    });
    it('sem voltar, a última loja é o destino', () => {
        const [t] = linksGoogleMaps(origem, [loja(1), loja(2)], { voltar: false });
        const u = new URL(t.url);
        expect(u.searchParams.get('destination')).toBe('Rua 2, 2, Recife - PE');
        expect(u.searchParams.get('waypoints')).toBe('Rua 1, 1, Recife - PE');
    });
    it('uma loja só, sem voltar: sem waypoints', () => {
        const [t] = linksGoogleMaps(origem, [loja(1)], { voltar: false });
        expect(new URL(t.url).searchParams.has('waypoints')).toBe(false);
    });
    it('muitas lojas: divide em trechos encadeados (limite do Google)', () => {
        const lojas = Array.from({ length: 14 }, (_, i) => loja(i + 1));
        const trechos = linksGoogleMaps(origem, lojas, { voltar: true });
        expect(trechos.length).toBe(2);
        const a = new URL(trechos[0].url); const b = new URL(trechos[1].url);
        expect(a.searchParams.get('waypoints')!.split('|').length).toBe(MAX_PARADAS_POR_LINK);
        expect(b.searchParams.get('origin')).toBe(a.searchParams.get('destination'));      // o 2º trecho continua de onde o 1º parou
        expect(b.searchParams.get('destination')).toBe(origem.endereco);
        expect(trechos[0].de).toBe(1); expect(trechos[1].ate).toBe(14);
    });
    it('parada sem endereço fica fora do trajeto', () => {
        const [t] = linksGoogleMaps(origem, [loja(1), loja(2, { endereco: '' })], { voltar: false });
        expect(new URL(t.url).searchParams.get('destination')).toBe('Rua 1, 1, Recife - PE');
        expect(linksGoogleMaps(origem, [loja(1, { endereco: '' })])).toEqual([]);
    });
    it('coordenada tem prioridade sobre o endereço', () => {
        const p = loja(1, { latitude: -8.06, longitude: -34.88 });
        expect(lugar(p)).toBe('-8.06,-34.88');
        expect(linkWaze(p)).toBe('https://waze.com/ul?ll=-8.06,-34.88&navigate=yes');
    });
    it('Waze por endereço codifica o texto', () => {
        expect(linkWaze(loja(1))).toBe(`https://waze.com/ul?q=${encodeURIComponent('Rua 1, 1, Recife - PE')}&navigate=yes`);
    });
    it('ordena pelo vizinho mais próximo quando há coordenadas', () => {
        const o = { endereco: 'CAB', latitude: 0, longitude: 0 };
        const longe = loja(1, { latitude: 0, longitude: 3 }); const perto = loja(2, { latitude: 0, longitude: 1 }); const meio = loja(3, { latitude: 0, longitude: 2 });
        expect(ordenarParadas(o, [longe, perto, meio]).map((p) => p.id)).toEqual(['s2', 's3', 's1']);
    });
    it('sem coordenadas mantém a ordem e manda quem não tem endereço para o fim', () => {
        const r = ordenarParadas(origem, [loja(1, { endereco: '' }), loja(2), loja(3)]);
        expect(r.map((p) => p.id)).toEqual(['s2', 's3', 's1']);
    });
    it('lê coordenadas digitadas no lugar do endereço', () => {
        expect(lerCoordenada('-8.0631, -34.8827')).toEqual({ latitude: -8.0631, longitude: -34.8827 });
        expect(lerCoordenada('Rua A, 12')).toBeNull();
        expect(lerCoordenada('95, 10')).toBeNull();
    });
    it('mapa embutido encadeia as paradas com +to:', () => {
        const url = linkMapaEmbutido(origem, [loja(1), loja(2)], true);
        expect(url).toContain('output=embed'); expect(url).toContain('+to:');
        expect(linkMapaEmbutido(origem, [], true)).toBe('');
    });
    it('texto para WhatsApp traz a ordem, os endereços e o link', () => {
        const t = roteiroEmTexto(origem, [loja(1, { itens: 3 }), loja(2)]);
        expect(t).toContain('1. Loja 1 — Rua 1, 1, Recife - PE (3 item(ns))'); expect(t).toContain('2. Loja 2'); expect(t).toContain('https://www.google.com/maps/dir/');
    });
    it('link de um lugar só', () => { expect(linkGoogleMapsLugar('Rua X, 1')).toBe('https://www.google.com/maps/search/?api=1&query=Rua%20X%2C%201'); });
});
