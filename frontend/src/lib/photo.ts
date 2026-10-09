/**
 * Preparo da foto do produto, feito no navegador ANTES do envio:
 *  - aceita JPG, PNG, WebP e foto do celular (inclusive HEIC do iPhone, quando o navegador abre);
 *  - recusa arquivos acima de 10 MB e imagens menores que 300 × 300 px;
 *  - gira conforme a posição do celular;
 *  - deixa QUADRADA (1:1) sem cortar o produto (fundo branco) — ou "aproximar", se preferir;
 *  - gera 600 × 600 px e miniatura de 200 × 200 px, em WebP (ou JPEG, se o navegador não gerar WebP);
 *  - remove os dados ocultos (localização, modelo do aparelho, data): o desenho no canvas não os copia.
 */
export const REGRAS_FOTO = {
    tamanhoMaximoMB: 10,
    resolucaoMinima: 300,
    lado: 600,
    ladoMiniatura: 200,
    formatos: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'],
};

export type Enquadramento = 'inteiro' | 'aproximar';

export interface FotoPreparada { foto: Blob; miniatura: Blob; previa: string; larguraOriginal: number; alturaOriginal: number; kb: number; }

const erro = (m: string) => Object.assign(new Error(m), { amigavel: true });

/** Lê a imagem respeitando a orientação gravada pelo celular. */
const decodificar = async (arquivo: Blob): Promise<ImageBitmap | HTMLImageElement> => {
    try {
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

const exportar = (canvas: HTMLCanvasElement, qualidade: number) => new Promise<Blob>((ok, falha) => {
    canvas.toBlob((webp) => {
        if (webp && webp.type === 'image/webp') return ok(webp);
        // navegadores que não geram WebP (alguns Safari): usa JPEG
        canvas.toBlob((jpg) => (jpg ? ok(jpg) : falha(erro('Não foi possível gerar a imagem.'))), 'image/jpeg', 0.85);
    }, 'image/webp', qualidade);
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
            : 'Não consegui abrir esta imagem. Tente outra foto.');
    }
    const w = (img as any).width; const h = (img as any).height;
    if (Math.min(w, h) < REGRAS_FOTO.resolucaoMinima) {
        throw erro(`A imagem é pequena demais (${w} × ${h} px). O mínimo é ${REGRAS_FOTO.resolucaoMinima} × ${REGRAS_FOTO.resolucaoMinima} px.`);
    }
    const grande = desenhar(img, w, h, REGRAS_FOTO.lado, modo);
    const pequena = desenhar(img, w, h, REGRAS_FOTO.ladoMiniatura, modo);
    const foto = await exportar(grande, 0.82);
    const miniatura = await exportar(pequena, 0.8);
    if ('close' in img) (img as ImageBitmap).close();
    return { foto, miniatura, previa: URL.createObjectURL(foto), larguraOriginal: w, alturaOriginal: h, kb: Math.round(foto.size / 1024) };
};
