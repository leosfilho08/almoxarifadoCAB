/**
 * Preparo da foto do produto, feito no navegador ANTES do envio:
 *  - aceita JPG, PNG, WebP e foto do celular (inclusive HEIC do iPhone, quando o navegador abre);
 *  - recusa arquivos acima de 40 MB e imagens menores que 300 × 300 px (fotos de câmeras atuais passam de 10 MB);
 *  - fotos grandes são reduzidas JÁ NA LEITURA, para não estourar a memória de celulares simples;
 *  - gira conforme a posição do celular;
 *  - deixa QUADRADA (1:1) sem cortar o produto (fundo branco) — ou "aproximar", se preferir;
 *  - gera 600 × 600 px e miniatura de 200 × 200 px, em WebP (ou JPEG, se o navegador não gerar WebP);
 *  - remove os dados ocultos (localização, modelo do aparelho, data): o desenho no canvas não os copia.
 */
export const REGRAS_FOTO = {
    tamanhoMaximoMB: 40,
    /** Acima disto (MB), a imagem é reduzida enquanto é aberta, em vez de carregada inteira. */
    reduzirAcimaDeMB: 6,
    ladoMaximoLeitura: 2400,
    resolucaoMinima: 300,
    lado: 600,
    ladoMiniatura: 200,
    formatos: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'],
};

import { reportClientError } from './api';

/** Mensagem para mostrar ao usuário + registro no servidor de falhas que acontecem só no aparelho (modelo, tipo e tamanho da foto). */
export const tratarFalhaFoto = (onde: string, e: any, arquivo?: Blob): string => {
    if (!e?.enviado) {
        const f = arquivo as File | undefined;
        reportClientError(onde, e?.etapa || 'preparar', e?.message || String(e), f ? `arquivo ${f.type || '?'} ${Math.round(f.size / 1024)} KB` : '');
    }
    return e?.amigavel ? e.message : `Não foi possível usar esta imagem${e?.name ? ` (${e.name}${e.message ? `: ${e.message}` : ''})` : ''}. Tente outra foto ou avise o TI.`;
};

export type Enquadramento = 'inteiro' | 'aproximar';

export interface FotoPreparada { foto: Blob; miniatura: Blob; previa: string; larguraOriginal: number; alturaOriginal: number; kb: number; }

/** Erro com mensagem pronta para o usuário e a etapa onde ocorreu (vai para o log do servidor). */
const erro = (m: string, etapa = 'validar') => Object.assign(new Error(m), { amigavel: true, etapa });

/** Lê a imagem respeitando a orientação gravada pelo celular. */
const decodificar = async (arquivo: Blob): Promise<ImageBitmap | HTMLImageElement> => {
    const grande = arquivo.size > REGRAS_FOTO.reduzirAcimaDeMB * 1024 * 1024;
    try {
        // foto de 12 MP ou mais: reduz ao abrir (a final tem só 600 px); evita travar a aba do navegador
        if (grande) {
            try { return await createImageBitmap(arquivo, { imageOrientation: 'from-image', resizeWidth: REGRAS_FOTO.ladoMaximoLeitura, resizeQuality: 'medium' } as any); } catch { /* navegador sem esta opção: tenta inteira */ }
        }
        return await createImageBitmap(arquivo, { imageOrientation: 'from-image' } as any);
    } catch {
        // alguns navegadores não decodificam via createImageBitmap: tenta pelo <img>
        const url = URL.createObjectURL(arquivo);
        try {
            return await new Promise<HTMLImageElement>((ok, falha) => {
                const img = new Image();
                img.onload = () => ok(img);
                img.onerror = () => falha(new Error('decodificar'));
                img.src = url;
            });
        } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
    }
};

const desenhar = (img: CanvasImageSource, w: number, h: number, lado: number, modo: Enquadramento) => {
    const canvas = document.createElement('canvas');
    canvas.width = lado; canvas.height = lado;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, lado, lado);
    ctx.imageSmoothingQuality = 'high';
    // inteiro: o produto todo cabe (sobra fundo branco) | aproximar: preenche o quadrado (corta as bordas)
    const escala = modo === 'inteiro' ? Math.min(lado / w, lado / h) : Math.max(lado / w, lado / h);
    const dw = w * escala; const dh = h * escala;
    ctx.drawImage(img, (lado - dw) / 2, (lado - dh) / 2, dw, dh);
    return canvas;
};

/** data:URL → Blob (plano B quando o navegador do celular devolve toBlob vazio). */
const dataUrlParaBlob = (url: string): Blob | null => {
    try {
        const [cab, b64] = url.split(',');
        const tipo = /data:([^;]+)/.exec(cab)?.[1] || 'image/jpeg';
        const bin = atob(b64); const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return new Blob([bytes], { type: tipo });
    } catch { return null; }
};

const exportar = (canvas: HTMLCanvasElement, qualidade: number) => new Promise<Blob>((ok, falha) => {
    const planoB = () => {
        // alguns celulares (memória baixa / WebView) devolvem toBlob nulo: tenta toDataURL em JPEG
        try { const b = dataUrlParaBlob(canvas.toDataURL('image/jpeg', 0.85)); if (b && b.size > 0) return ok(b); } catch { /* segue para o erro */ }
        falha(erro('O celular não conseguiu preparar a foto (pouca memória?). Feche outras abas/apps e tente de novo, ou tire a foto em resolução menor.', 'exportar'));
    };
    try {
        canvas.toBlob((webp) => {
            if (webp && webp.type === 'image/webp') return ok(webp);
            // navegadores que não geram WebP (alguns Safari): usa JPEG
            try { canvas.toBlob((jpg) => (jpg ? ok(jpg) : planoB()), 'image/jpeg', 0.85); } catch { planoB(); }
        }, 'image/webp', qualidade);
    } catch { planoB(); }
});

/** Valida e prepara a foto. Lança erro com mensagem pronta para mostrar ao usuário. */
export const prepararFoto = async (arquivo: Blob, modo: Enquadramento = 'inteiro'): Promise<FotoPreparada> => {
    const tipo = (arquivo.type || '').toLowerCase();
    const nome = ((arquivo as File).name || '').toLowerCase();
    const pareceHeic = /\.(heic|heif)$/.test(nome) || tipo.includes('heic') || tipo.includes('heif');
    if (tipo && !REGRAS_FOTO.formatos.includes(tipo) && !pareceHeic) {
        throw erro('Formato não aceito. Use foto JPG, PNG, WebP ou tire a foto pela câmera.');
    }
    if (arquivo.size > REGRAS_FOTO.tamanhoMaximoMB * 1024 * 1024) {
        throw erro(`A imagem tem ${(arquivo.size / 1024 / 1024).toFixed(1)} MB. O limite é ${REGRAS_FOTO.tamanhoMaximoMB} MB.`);
    }
    let img: ImageBitmap | HTMLImageElement;
    try { img = await decodificar(arquivo); } catch {
        throw erro(pareceHeic
            ? 'Este navegador não abre fotos HEIC do iPhone. Use "Tirar foto" (o celular converte sozinho) ou envie em JPG.'
            : 'Não consegui abrir esta imagem. Tente outra foto.', 'abrir');
    }
    const w = (img as any).width; const h = (img as any).height;
    if (Math.min(w, h) < REGRAS_FOTO.resolucaoMinima) {
        throw erro(`A imagem é pequena demais (${w} × ${h} px). O mínimo é ${REGRAS_FOTO.resolucaoMinima} × ${REGRAS_FOTO.resolucaoMinima} px.`);
    }
    let foto: Blob; let miniatura: Blob;
    try {
        const grande = desenhar(img, w, h, REGRAS_FOTO.lado, modo);
        const pequena = desenhar(img, w, h, REGRAS_FOTO.ladoMiniatura, modo);
        foto = await exportar(grande, 0.82);
        miniatura = await exportar(pequena, 0.8);
    } catch (e: any) {
        if (e?.amigavel) throw e;
        throw erro('O celular não conseguiu redimensionar a foto. Tente de novo ou use uma foto menor.', 'desenhar');
    } finally { if ('close' in img) (img as ImageBitmap).close(); }
    return { foto, miniatura, previa: URL.createObjectURL(foto), larguraOriginal: w, alturaOriginal: h, kb: Math.round(foto.size / 1024) };
};
