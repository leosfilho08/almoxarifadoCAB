import type { ImagemSugerida } from './api';
/** Texto de crédito exigido pelas licenças Creative Commons (mesma regra do servidor). */
export const textoCredito = (s: Pick<ImagemSugerida, 'autor' | 'licenca' | 'fonte'>) =>
    [s.autor && `Foto: ${s.autor}`, s.licenca, s.fonte && `via ${s.fonte}`].filter(Boolean).join(' · ').slice(0, 300);
