/**
 * Roteiro de compras: monta, a partir dos fornecedores da compra, o caminho do comprador
 * (colégio → lojas → colégio) e os links para abrir no Google Maps ou no Waze.
 * Funciona sem chave de API: usa só os links públicos dos aplicativos.
 */
export interface Parada {
    id: string;            // supplierId
    nome: string;
    endereco?: string;
    latitude?: number | null;
    longitude?: number | null;
    itens?: number;
    total?: number;
}
export interface Origem { endereco: string; latitude?: number | null; longitude?: number | null }

/** Limite de pontos intermediários que o Google Maps aceita num único link. */
export const MAX_PARADAS_POR_LINK = 9;

const temCoord = (p: { latitude?: number | null; longitude?: number | null }) =>
    typeof p.latitude === 'number' && typeof p.longitude === 'number' && isFinite(p.latitude) && isFinite(p.longitude);

/** Texto que o app entende como lugar: coordenada quando houver, senão o endereço. */
export const lugar = (p: { endereco?: string; latitude?: number | null; longitude?: number | null }): string =>
    temCoord(p) ? `${p.latitude},${p.longitude}` : String(p.endereco || '').trim();

export const temLugar = (p: Parada) => lugar(p) !== '';

const km = (a: Parada | Origem, b: Parada | Origem) => {
    const R = 6371; const rad = (g: number) => (g * Math.PI) / 180;
    const dLat = rad((b.latitude as number) - (a.latitude as number)); const dLon = rad((b.longitude as number) - (a.longitude as number));
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude as number)) * Math.cos(rad(b.latitude as number)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
};

/**
 * Ordena pela proximidade (vizinho mais próximo) quando TODAS as paradas e a origem têm coordenadas.
 * Sem coordenadas não dá para medir distância offline: mantém a ordem recebida (o comprador pode reordenar).
 * Paradas sem endereço vão para o fim.
 */
export const ordenarParadas = (origem: Origem | null, paradas: Parada[]): Parada[] => {
    const com = paradas.filter(temLugar); const sem = paradas.filter((p) => !temLugar(p));
    if (origem && temCoord(origem) && com.length > 1 && com.every(temCoord)) {
        const restantes = [...com]; const ordem: Parada[] = []; let atual: Parada | Origem = origem;
        while (restantes.length) {
            let melhor = 0;
            restantes.forEach((p, i) => { if (km(atual, p) < km(atual, restantes[melhor])) melhor = i; });
            const [prox] = restantes.splice(melhor, 1); ordem.push(prox); atual = prox;
        }
        return [...ordem, ...sem];
    }
    return [...com, ...sem];
};

const enc = encodeURIComponent;

/** Abre um lugar só no Google Maps (conferir o endereço). */
export const linkGoogleMapsLugar = (endereco: string) => `https://www.google.com/maps/search/?api=1&query=${enc(endereco)}`;

/**
 * Links do Google Maps com o trajeto completo. O Google aceita até 9 pontos intermediários por link;
 * acima disso o roteiro é dividido em trechos que continuam um do outro.
 * `voltar`: termina de volta na origem (colégio).
 */
export const linksGoogleMaps = (origem: Origem, paradas: Parada[], { voltar = true, modo = 'driving' }: { voltar?: boolean; modo?: 'driving' | 'walking' | 'transit' } = {}): { url: string; de: number; ate: number }[] => {
    const pontos = paradas.filter(temLugar);
    if (!pontos.length) return [];
    const base = lugar(origem);
    const destinos = [...pontos.map(lugar), ...(voltar && base ? [base] : [])];
    const trechos: { url: string; de: number; ate: number }[] = [];
    const tam = MAX_PARADAS_POR_LINK + 1;      // N pontos intermediários + o destino do trecho
    let partida = base; let i = 0;
    while (i < destinos.length) {
        const fatia = destinos.slice(i, i + tam);
        const destino = fatia[fatia.length - 1]; const meio = fatia.slice(0, -1);
        const p = [`api=1`, partida ? `origin=${enc(partida)}` : '', `destination=${enc(destino)}`, meio.length ? `waypoints=${meio.map(enc).join('%7C')}` : '', `travelmode=${modo}`].filter(Boolean);
        trechos.push({ url: `https://www.google.com/maps/dir/?${p.join('&')}`, de: i + 1, ate: Math.min(i + fatia.length, pontos.length) });
        partida = destino; i += fatia.length;
    }
    return trechos;
};

/** Waze só aceita UM destino por link: um link por loja, na ordem do roteiro. */
export const linkWaze = (p: { endereco?: string; latitude?: number | null; longitude?: number | null }) =>
    temCoord(p) ? `https://waze.com/ul?ll=${p.latitude},${p.longitude}&navigate=yes` : `https://waze.com/ul?q=${enc(String(p.endereco || '').trim())}&navigate=yes`;

/** Mapa embutido (sem chave de API). Formato clássico do Google Maps; se o Google deixar de aceitar, os links continuam valendo. */
export const linkMapaEmbutido = (origem: Origem, paradas: Parada[], voltar = true): string => {
    const pontos = paradas.filter(temLugar).map(lugar);
    if (!pontos.length) return '';
    const base = lugar(origem);
    const destinos = [...pontos, ...(voltar && base ? [base] : [])];
    if (!destinos.length) return '';
    return `https://maps.google.com/maps?output=embed&hl=pt-BR&saddr=${enc(base)}&daddr=${destinos.map(enc).join('+to:')}`;
};

/** Texto para colar no WhatsApp: ordem das lojas com endereço e link. */
export const roteiroEmTexto = (origem: Origem, paradas: Parada[], voltar = true): string => {
    const linhas = paradas.filter(temLugar).map((p, i) => `${i + 1}. ${p.nome} — ${p.endereco || lugar(p)}${p.itens ? ` (${p.itens} item(ns))` : ''}`);
    const links = linksGoogleMaps(origem, paradas, { voltar });
    return [`Roteiro de compras — saída: ${origem.endereco}`, ...linhas, voltar ? 'Retorno ao colégio.' : '', ...links.map((l, i) => `Google Maps${links.length > 1 ? ` (trecho ${i + 1})` : ''}: ${l.url}`)].filter(Boolean).join('\n');
};

/** "-8.0631, -34.8827" digitado no lugar do endereço vira coordenada (útil quando o endereço da nota não acha a loja). */
export const lerCoordenada = (texto?: string): { latitude: number; longitude: number } | null => {
    const m = String(texto || '').trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,;]\s*(-?\d{1,3}(?:\.\d+)?)$/);
    if (!m) return null;
    const latitude = Number(m[1]); const longitude = Number(m[2]);
    return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
};
