/**
 * Motor de etiquetas (produto, prateleira, placa de categoria e patrimônio).
 * Gera páginas em milímetros reais: a mesma saída é usada na pré-visualização
 * e na impressão — o que se vê na tela é o que sai no papel.
 */
import { escapeHtml as esc } from './print';
import logoUrl from '../logo-cab.png';

export interface LabelFormat {
    id: string;
    name: string;
    hint: string;
    pageW: number; pageH: number;   // mm
    cols: number; rows: number;
    w: number; h: number;           // tamanho da etiqueta (mm)
    top: number; left: number;      // margens da folha (mm)
    gapX: number; gapY: number;     // espaço entre etiquetas (mm)
}

export const LABEL_FORMATS: LabelFormat[] = [
    // Colacril CA4356 (= Pimaco A4356): A4, 100 folhas, 33 por folha (3 colunas × 11 linhas). Margens: 8,8 mm em cima/embaixo e 7,2 mm nas laterais.
    { id: 'colacril-ca4356', name: 'Colacril CA4356 · A4 · 33 por folha (63,5 × 25,4 mm)', hint: 'Etiqueta adesiva Colacril CA4356 (100 folhas = 3.300 etiquetas) — plaqueta de patrimônio', pageW: 210, pageH: 297, cols: 3, rows: 11, w: 63.5, h: 25.4, top: 8.8, left: 7.2, gapX: 2.5, gapY: 0 },
    { id: 'a4-3x7', name: 'A4 · 21 por folha (63,5 × 38,1 mm)', hint: 'Folha de etiquetas padrão 3 colunas × 7 linhas', pageW: 210, pageH: 297, cols: 3, rows: 7, w: 63.5, h: 38.1, top: 15.15, left: 7.2, gapX: 2.5, gapY: 0 },
    { id: 'a4-2x7', name: 'A4 · 14 por folha (99,1 × 38,1 mm)', hint: 'Boa para prateleira: nome + quantidade', pageW: 210, pageH: 297, cols: 2, rows: 7, w: 99.1, h: 38.1, top: 15.15, left: 4.65, gapX: 2.5, gapY: 0 },
    { id: 'a4-2x5', name: 'A4 · 10 por folha (99,1 × 57 mm)', hint: 'Prateleira com letras grandes', pageW: 210, pageH: 297, cols: 2, rows: 5, w: 99.1, h: 57, top: 6, left: 4.65, gapX: 2.5, gapY: 0 },
    { id: 'a4-2x4', name: 'A4 · 8 por folha (99 × 67,7 mm)', hint: 'Prateleira grande / caixas organizadoras', pageW: 210, pageH: 297, cols: 2, rows: 4, w: 99, h: 67.7, top: 13.1, left: 4.5, gapX: 3, gapY: 0 },
    { id: 'a4-4x10', name: 'A4 · 40 por folha (48,5 × 25,4 mm)', hint: 'Etiquetas pequenas para produtos', pageW: 210, pageH: 297, cols: 4, rows: 10, w: 48.5, h: 25.4, top: 21.5, left: 8, gapX: 0, gapY: 0 },
    { id: 'a4-1x3', name: 'A4 · 3 por folha (190 × 90 mm)', hint: 'Faixa larga para frente de prateleira (recortar)', pageW: 210, pageH: 297, cols: 1, rows: 3, w: 190, h: 90, top: 10, left: 10, gapX: 0, gapY: 3 },
    { id: 'a4-plate', name: 'A4 paisagem · placa de categoria', hint: '1 placa por folha, letras bem grandes', pageW: 297, pageH: 210, cols: 1, rows: 1, w: 277, h: 190, top: 10, left: 10, gapX: 0, gapY: 0 },
    { id: 'thermal-100x50', name: 'Térmica 100 × 50 mm (rolo)', hint: 'Impressoras de etiqueta (Zebra, Elgin, Argox...)', pageW: 100, pageH: 50, cols: 1, rows: 1, w: 100, h: 50, top: 0, left: 0, gapX: 0, gapY: 0 },
    { id: 'thermal-60x40', name: 'Térmica 60 × 40 mm (rolo)', hint: 'Impressoras de etiqueta', pageW: 60, pageH: 40, cols: 1, rows: 1, w: 60, h: 40, top: 0, left: 0, gapX: 0, gapY: 0 },
];

export type LabelKind = 'product' | 'shelf' | 'plate' | 'patrimony' | 'storage';

export interface LabelData {
    kind: LabelKind;
    title: string;          // nome do produto / categoria / bem
    subtitle?: string;      // descrição
    category?: string;
    code?: string;          // REF / tombamento
    qty?: string;           // "4" (prateleira)
    unit?: string;          // "UND"
    location?: string;      // "Prateleira A · Nível 2"
    extra?: string;         // setor de destino, valor, mínimo...
    qr?: string;            // data URL do QR Code
    categoryIcon?: string;  // SVG do ícone da categoria (patrimônio)
    items?: string[];       // nomes dos itens impressos na etiqueta do local (opcional)
    moreItems?: number;     // quantos itens não couberam na lista impressa
}

export interface RenderOptions {
    format: LabelFormat;
    offsetTop?: number;     // ajuste fino (mm)
    offsetLeft?: number;
    startAt?: number;       // começar na etiqueta nº (1 = primeira) — reaproveita folhas usadas
    outline?: boolean;      // contorno para recorte em papel comum
    showLogo?: boolean;
}

/** Tamanho de fonte (mm) que cabe o texto em N linhas dentro da largura/altura disponíveis. */
const fitFont = (text: string, widthMm: number, heightMm: number, maxLines: number, max: number, min: number, charW = 0.56) => {
    const clean = text.trim();
    const len = Math.max(4, clean.length);
    // largura média de um caractere ≈ charW × tamanho da fonte (0,56 normal; 0,66 maiúsculas em negrito)
    const longestWord = Math.max(3, ...clean.split(/\s+/).map((w) => w.length));
    const byWord = widthMm / (longestWord * charW);          // a maior palavra cabe inteira na linha
    // tenta com menos linhas primeiro (letra maior) e só usa mais linhas se precisar
    let best = min;
    for (let lines = 1; lines <= maxLines; lines++) {
        const byWidth = (widthMm * lines * 0.92) / (len * charW);
        const byHeight = heightMm / (lines * 1.12);
        const fs = Math.min(max, byWidth, byHeight, byWord);
        if (fs > best) best = fs;
    }
    return Math.max(min, best);
};

const logo = () => new URL(logoUrl, window.location.origin).href;

const renderLabel = (d: LabelData, f: LabelFormat, o: RenderOptions) => {
    const pad = Math.max(1.5, Math.min(4, f.h * 0.07));
    const innerW = f.w - pad * 2;
    const innerH = f.h - pad * 2;
    const small = Math.max(1.9, Math.min(3.2, f.h * 0.075));

    if (d.kind === 'plate') {
        const titleFs = fitFont(d.title.toUpperCase(), innerW, innerH * 0.55, 2, innerH * 0.4, 6, 0.7);
        return `<div class="lb plate" style="padding:${pad}mm">
          ${o.showLogo ? `<img class="plate-logo" src="${logo()}" style="height:${Math.min(22, innerH * 0.14)}mm"/>` : ''}
          <div class="plate-title" style="font-size:${titleFs}mm">${esc(d.title)}</div>
          ${d.location ? `<div class="plate-loc" style="font-size:${Math.min(14, innerH * 0.08)}mm">${esc(d.location)}</div>` : ''}
          ${d.extra ? `<div class="plate-extra" style="font-size:${Math.min(8, innerH * 0.05)}mm">${esc(d.extra)}</div>` : ''}
        </div>`;
    }

    if (d.kind === 'storage') {
        // Cartão do armário/prateleira: QR grande à esquerda; nome enorme, tipo e (opcional) lista de itens à direita
        const band = Math.max(4.5, f.h * 0.13);
        const qrSize = d.qr ? Math.min(innerH - band - 1, f.w * 0.42) : 0;
        const textW = innerW - (qrSize ? qrSize + 3 : 0);
        const listLines = d.items?.length ? Math.max(0, Math.floor((innerH - band - 2) * 0.5 / (small * 1.25))) : 0;
        const shown = (d.items || []).slice(0, Math.max(0, listLines - (d.moreItems || (d.items?.length || 0) > listLines ? 1 : 0)));
        const hidden = (d.items?.length || 0) - shown.length + (d.moreItems || 0);
        const titleFs = fitFont(d.title.toUpperCase(), textW, innerH * (shown.length ? 0.32 : 0.5), 2, f.h * 0.3, 4, 0.68);
        return `<div class="lb stor">
          <div class="band" style="height:${band}mm;font-size:${band * 0.5}mm;padding:0 ${pad}mm">
            <span class="band-cat">${esc(d.category || 'LOCAL')}</span><span class="band-code">ALMOXARIFADO CAB</span>
          </div>
          <div class="stor-body" style="padding:${pad * 0.8}mm ${pad}mm;gap:3mm">
            ${d.qr ? `<div class="stor-qr" style="width:${qrSize}mm"><img class="qr" src="${d.qr}" style="width:${qrSize}mm;height:${qrSize}mm"/></div>` : ''}
            <div class="stor-text" style="width:${textW}mm">
              <div class="stor-title" style="font-size:${titleFs}mm">${esc(d.title)}</div>
              ${d.extra ? `<div class="stor-extra" style="font-size:${small * 1.15}mm">${esc(d.extra)}</div>` : ''}
              ${shown.length ? `<ul class="stor-list" style="font-size:${small}mm">${shown.map((n) => `<li>${esc(n)}</li>`).join('')}${hidden > 0 ? `<li class="more">+ ${hidden} ${hidden === 1 ? 'item' : 'itens'} — leia o QR Code</li>` : ''}</ul>` : ''}
              ${d.qr && !shown.length && f.h >= 40 ? `<div class="stor-hint" style="font-size:${small}mm">Leia o QR Code para ver o que está guardado aqui</div>` : ''}
            </div>
          </div>
        </div>`;
    }

    if (d.kind === 'shelf') {
        const band = Math.max(4, f.h * 0.17);
        const hasQty = !!d.qty;
        const qtyW = hasQty ? Math.min(innerW * 0.34, 40) : 0;
        const qrSize = d.qr ? Math.min(innerH - band - 2, f.w * 0.2, 22) : 0;
        const nameW = innerW - qtyW - (qrSize ? qrSize + 2 : 0) - (hasQty ? 2 : 0);
        const nameH = innerH - band - (d.location ? small * 1.6 : 0) - 1;
        const nameFs = fitFont(d.title.toUpperCase(), nameW, nameH, 4, f.h * 0.2, 2, 0.68);
        const qtyFs = hasQty ? fitFont(d.qty!, qtyW * 0.9, nameH * 0.7, 1, f.h * 0.34, 4, 0.62) : 0;
        return `<div class="lb shelf">
          <div class="band" style="height:${band}mm;font-size:${band * 0.5}mm;padding:0 ${pad}mm">
            <span class="band-cat">${esc(d.category || '')}</span>${d.code ? `<span class="band-code">${esc(d.code)}</span>` : ''}
          </div>
          <div class="shelf-body" style="padding:${pad * 0.7}mm ${pad}mm ${pad * 0.6}mm">
            <div class="shelf-name" style="font-size:${nameFs}mm">${esc(d.title)}</div>
            ${hasQty ? `<div class="shelf-qty" style="width:${qtyW}mm"><b style="font-size:${qtyFs}mm">${esc(d.qty!)}</b><span style="font-size:${Math.max(2.2, qtyFs * 0.32)}mm">${esc(d.unit || '')}</span></div>` : ''}
            ${d.qr ? `<img class="qr" src="${d.qr}" style="width:${qrSize}mm;height:${qrSize}mm"/>` : ''}
          </div>
          ${d.location ? `<div class="shelf-loc" style="font-size:${small}mm;padding:0 ${pad}mm ${pad * 0.5}mm">${esc(d.location)}</div>` : ''}
        </div>`;
    }

    // Plaqueta de patrimônio em etiqueta baixa (≤ 30 mm, ex.: Colacril CA4356 63,5 × 25,4): QR à esquerda e 4 linhas de texto
    if (d.kind === 'patrimony' && f.h <= 30) {
        const padC = Math.max(pad, 1.8);
        const qrS = d.qr ? Math.min(f.h - padC * 2, 22) : 0;
        const tw = f.w - padC * 2 - (qrS ? qrS + 1.8 : 0);
        const headS = 2.1;
        const codeS = fitFont(d.code || '', tw, innerH * 0.34, 1, 6.6, 3.6, 0.62);
        const nameS = fitFont(d.title, tw, innerH * 0.4, 2, 3.1, 2.1, 0.55);
        return `<div class="lb pat-compact" style="padding:${Math.max(pad, 1.8)}mm;gap:1.8mm">
          ${d.qr ? `<img class="qr" src="${d.qr}" style="width:${qrS}mm;height:${qrS}mm"/>` : ''}
          <div class="pc-text" style="width:${tw}mm">
            <div class="pc-head" style="font-size:${headS}mm">${d.categoryIcon ? `<span class="cat-ico" style="width:${headS * 1.3}mm;height:${headS * 1.3}mm">${d.categoryIcon}</span>` : ''}${esc(d.category || 'PATRIMÔNIO')}<span class="pc-cab"> · CAB</span></div>
            <div class="pc-code" style="font-size:${codeS}mm">${esc(d.code || '')}</div>
            <div class="pc-name" style="font-size:${nameS}mm">${esc(d.title)}</div>
            ${d.location ? `<div class="pc-loc" style="font-size:${headS}mm">${esc(d.location)}</div>` : ''}
          </div>
        </div>`;
    }

    // Produto e patrimônio: QR à esquerda (se houver), textos à direita
    const qrSize = d.qr ? Math.min(innerH, innerW * 0.42) : 0;
    const textW = innerW - (qrSize ? qrSize + 2 : 0);
    const isPat = d.kind === 'patrimony';
    const headFs = Math.max(1.8, Math.min(2.8, f.h * 0.07));
    const codeFs = isPat ? fitFont(d.code || '', textW, innerH * 0.3, 1, f.h * 0.24, 3) : 0;
    const titleFs = fitFont(d.title, textW, innerH * (isPat ? 0.35 : 0.5), isPat ? 2 : 3, f.h * 0.14, 1.8, 0.6);
    return `<div class="lb prod" style="padding:${pad}mm;gap:2mm">
      ${d.qr ? `<img class="qr" src="${d.qr}" style="width:${qrSize}mm;height:${qrSize}mm"/>` : ''}
      <div class="prod-text" style="width:${textW}mm">
        <div class="prod-head" style="font-size:${headFs}mm">${isPat
            ? `${d.categoryIcon ? `<span class="cat-ico" style="width:${headFs * 1.25}mm;height:${headFs * 1.25}mm">${d.categoryIcon}</span>` : ''}${esc(d.category || 'PATRIMÔNIO')} · CAB`
            : esc(d.category || 'ALMOXARIFADO CAB')}</div>
        ${isPat ? `<div class="pat-code" style="font-size:${codeFs}mm">${esc(d.code || '')}</div>` : ''}
        <div class="prod-title" style="font-size:${titleFs}mm">${esc(d.title)}</div>
        ${d.subtitle ? `<div class="prod-sub" style="font-size:${headFs}mm">${esc(d.subtitle)}</div>` : ''}
        <div class="prod-foot" style="font-size:${headFs}mm">
          ${!isPat && d.code ? `<span>REF ${esc(d.code)}</span>` : ''}
          ${d.location ? `<span>${esc(d.location)}</span>` : ''}
          ${d.extra ? `<span>${esc(d.extra)}</span>` : ''}
        </div>
        ${isPat && d.qr && f.h >= 30 ? `<div class="pat-hint" style="font-size:${headFs * 0.9}mm">Leia o QR Code: local e responsável sempre atualizados</div>` : ''}
      </div>
    </div>`;
};

export const LABEL_CSS = `
*{box-sizing:border-box;margin:0;padding:0}
body{background:#fff;font-family:Arial,Helvetica,sans-serif;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.page{position:relative;overflow:hidden;background:#fff;page-break-after:always;break-after:page}
.page:last-child{page-break-after:auto;break-after:auto}
.cell{position:absolute;overflow:hidden}
.cell.outline{outline:0.2mm dashed #9ca3af;outline-offset:-0.1mm}
.lb{width:100%;height:100%;display:flex;overflow:hidden}
.qr{flex-shrink:0;image-rendering:pixelated;align-self:center}
.prod{align-items:center}
.prod-text{display:flex;flex-direction:column;justify-content:center;height:100%;min-width:0}
.prod-head{font-weight:700;text-transform:uppercase;letter-spacing:.02em;color:#333;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cat-ico{display:inline-flex;vertical-align:-.25em;margin-right:.8mm}.cat-ico svg{width:100%;height:100%}
.pat-hint{color:#444;font-weight:600;margin-top:.5mm;line-height:1.1}
.pat-code{font-weight:900;line-height:1;letter-spacing:.02em}
.prod-title{font-weight:800;line-height:1.08;margin-top:.6mm;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow-wrap:break-word}
.prod-sub{color:#333;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:.4mm}
.prod-foot{display:flex;flex-wrap:wrap;gap:0 2mm;margin-top:.6mm;color:#222;font-weight:700}
.pat-compact{align-items:center}
.pc-text{display:flex;flex-direction:column;justify-content:flex-start;height:100%;padding-top:.6mm;min-width:0;line-height:1.05}
.pc-head{font-weight:800;text-transform:uppercase;letter-spacing:.02em;color:#222;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pc-cab{font-weight:700;color:#555}
.pc-code{font-weight:900;letter-spacing:.03em;line-height:1;margin:.5mm 0 .4mm;white-space:nowrap}
.pc-name{font-weight:700;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow-wrap:anywhere;line-height:1.08}
.pc-loc{font-weight:600;color:#333;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:.4mm}
.shelf{flex-direction:column}
.band{display:flex;align-items:center;justify-content:space-between;gap:2mm;background:#111;color:#fff;font-weight:800;text-transform:uppercase;letter-spacing:.04em;flex-shrink:0}
.band-cat{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.band-code{font-weight:600;opacity:.85;white-space:nowrap}
.shelf-body{flex:1;display:flex;align-items:center;gap:2mm;min-height:0}
.shelf-name{flex:1;min-width:0;font-weight:900;line-height:1.05;text-transform:uppercase;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow-wrap:break-word;hyphens:auto}
.shelf-qty{flex-shrink:0;display:flex;flex-direction:column;align-items:center;justify-content:center;border-left:.5mm solid #111;padding-left:2mm;line-height:1}
.shelf-qty b{font-weight:900}
.shelf-qty span{font-weight:800;text-transform:uppercase;margin-top:.8mm}
.shelf-loc{font-weight:700;color:#222;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.stor{flex-direction:column;border:.5mm solid #111;border-radius:2mm}
.stor-body{flex:1;display:flex;align-items:center;min-height:0}
.stor-qr{flex-shrink:0;display:flex;align-items:center;justify-content:center}
.stor-text{display:flex;flex-direction:column;justify-content:center;min-width:0;height:100%}
.stor-title{font-weight:900;line-height:1.02;text-transform:uppercase;overflow-wrap:break-word;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}
.stor-extra{font-weight:700;color:#222;margin-top:.8mm}
.stor-list{list-style:none;margin-top:1.2mm;font-weight:600;line-height:1.25;color:#111;overflow:hidden}
.stor-list li{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.stor-list li:before{content:"• "}.stor-list li.more{font-weight:800;margin-top:.4mm}.stor-list li.more:before{content:""}
.stor-hint{margin-top:1.2mm;font-weight:700;color:#333;line-height:1.15}
.plate{flex-direction:column;align-items:center;justify-content:center;text-align:center;border:1.2mm solid #111;border-radius:3mm;gap:3mm}
.plate-title{font-weight:900;text-transform:uppercase;line-height:1.02;overflow-wrap:break-word}
.plate-loc{font-weight:800}
.plate-extra{color:#333;font-weight:600}
`;

/** Monta todas as páginas. Retorna o HTML (sem <html>) e a contagem de folhas. */
export const renderLabelPages = (labels: LabelData[], o: RenderOptions) => {
    const f = o.format;
    const perPage = f.cols * f.rows;
    const skip = Math.max(0, Math.min(perPage - 1, (o.startAt || 1) - 1));
    const slots: (LabelData | null)[] = [...Array(skip).fill(null), ...labels];
    const pages: string[] = [];
    for (let i = 0; i < slots.length; i += perPage) {
        const cells = slots.slice(i, i + perPage).map((d, idx) => {
            if (!d) return '';
            const col = idx % f.cols, row = Math.floor(idx / f.cols);
            const left = f.left + (o.offsetLeft || 0) + col * (f.w + f.gapX);
            const top = f.top + (o.offsetTop || 0) + row * (f.h + f.gapY);
            return `<div class="cell${o.outline ? ' outline' : ''}" style="left:${left}mm;top:${top}mm;width:${f.w}mm;height:${f.h}mm">${renderLabel(d, f, o)}</div>`;
        }).join('');
        pages.push(`<div class="page" style="width:${f.pageW}mm;height:${f.pageH}mm">${cells}</div>`);
    }
    return { html: pages.join(''), pages: pages.length, perPage };
};

export const labelDocument = (bodyHtml: string, f: LabelFormat, forPrint: boolean) => `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/>
<title>Etiquetas GAP</title><style>@page{size:${f.pageW}mm ${f.pageH}mm;margin:0}${LABEL_CSS}
${forPrint ? '' : 'html,body{background:#e5e7eb}.page{margin:0 auto 6mm;box-shadow:0 1mm 4mm rgba(0,0,0,.25)}body{padding:6mm 0}'}</style></head>
<body>${bodyHtml}${forPrint ? '<script>window.onload=function(){setTimeout(function(){window.focus();window.print()},300)}<\/script>' : ''}</body></html>`;

export const printLabels = (bodyHtml: string, f: LabelFormat) => {
    const w = window.open('', '_blank');
    if (!w) { alert('Libere pop-ups para imprimir as etiquetas.'); return; }
    w.document.write(labelDocument(bodyHtml, f, true));
    w.document.close();
};
