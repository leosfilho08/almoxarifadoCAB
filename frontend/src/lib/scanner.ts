/** Regras do leitor de câmera que não dependem do navegador (por isso são testáveis). */

/** A câmera só funciona em endereço seguro (https:// ou localhost). */
export const cameraDisponivel = (w: { isSecureContext?: boolean; navigator?: { mediaDevices?: { getUserMedia?: unknown } } } = window as any) =>
    !!w.isSecureContext && !!w.navigator?.mediaDevices?.getUserMedia;

/**
 * Evita contar duas vezes o mesmo código enquanto a câmera ainda está apontada para ele.
 * Devolve true se a leitura deve ser aceita.
 */
export const aceitarLeitura = (codigo: string, ultimo: { codigo: string; em: number } | null, agora: number, janelaMs = 2000) =>
    !!codigo && !(ultimo && ultimo.codigo === codigo && agora - ultimo.em < janelaMs);

/** Código de barras de produto: só os dígitos; QR Code e outros textos ficam como vieram. */
export const limparLeitura = (texto: string) => {
    const t = (texto || '').trim();
    return /^[\d\s-]{8,}$/.test(t) ? t.replace(/\D/g, '') : t;
};

/** Formatos de cada uso: produto (barras), cupom/patrimônio (QR) ou ambos. */
export type Alvo = 'barras' | 'qr' | 'todos';
export const FORMATOS_NATIVOS: Record<Alvo, string[]> = {
    barras: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf'],
    qr: ['qr_code'],
    todos: ['qr_code', 'ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf'],
};
