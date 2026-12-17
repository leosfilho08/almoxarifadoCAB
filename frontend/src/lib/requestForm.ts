import { RETIRADA_DIAS } from './pickupDays';

/**
 * Formulário de pedido de material: folha para preencher à mão, com um QR Code que abre a
 * consulta de estoque (/public/estoque) — o professor vê o que existe antes de escrever o pedido.
 * O QR é só leitura: não cria pedido.
 *
 * Três tamanhos, todos em A4 e com marca de corte:
 *   - 1 por folha  (folha cheia, muitas linhas)
 *   - 2 por folha  (meia folha — "mini formulário")
 *   - 4 por folha  (quarto de folha — cabe no bolso / vira canhoto)
 *
 * Arquivo sem dependência de React/DOM para poder ser testado.
 */

export type FormLayoutId = 'full' | 'half' | 'quarter';

export interface FormLayout {
    id: FormLayoutId;
    label: string;
    hint: string;
    cols: number;
    rows: number;
    /** Linhas para escrever os materiais */
    lines: number;
    /** Medidas em mm */
    w: number; h: number; left: number; top: number; gapX: number; gapY: number;
    /** Tamanho da letra (pt), do QR e do logo (mm) */
    fs: number; qr: number; logo: number;
}

const PAGE_W = 210;
const PAGE_H = 297;

export const FORM_LAYOUTS: FormLayout[] = [
    { id: 'full', label: '1', hint: '1 por folha · A4 inteira · 18 linhas', cols: 1, rows: 1, lines: 18, w: 194, h: 281, left: 8, top: 8, gapX: 0, gapY: 0, fs: 10, qr: 30, logo: 15 },
    { id: 'half', label: '2', hint: '2 por folha · meia folha (A5) · 7 linhas', cols: 1, rows: 2, lines: 7, w: 194, h: 137, left: 8, top: 8, gapX: 0, gapY: 7, fs: 9, qr: 25, logo: 11 },
    { id: 'quarter', label: '4', hint: '4 por folha · quarto de folha (A6) · 6 linhas', cols: 2, rows: 2, lines: 6, w: 95, h: 137, left: 8, top: 8, gapX: 4, gapY: 7, fs: 7.5, qr: 21, logo: 9 },
];

export const layoutById = (id: string) => FORM_LAYOUTS.find((l) => l.id === id) || FORM_LAYOUTS[1];

export interface FormSheet {
    /** Nome impresso do setor; vazio = o solicitante escreve à mão */
    sectorName: string;
    /** Imagem (data URL) do QR da consulta de estoque; vazio = sem QR */
    qr?: string;
}

export interface FormOptions {
    layout: FormLayout;
    logoUrl?: string;
    /** QR Code do pedido pelo celular */
    showQr: boolean;
    /** Canhoto destacável para o solicitante guardar */
    showStub: boolean;
    /** Contorno tracejado para recortar em papel comum */
    outline: boolean;
    /** Dias de retirada por extenso (vem da configuração); padrão: segundas e quintas-feiras */
    pickupText?: string;
}

export const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** Endereço que o QR abre: a consulta pública do estoque (somente leitura). */
export const stockUrl = (base: string) => `${String(base).replace(/\/+$/, '')}/public/estoque`;

const field = (label: string, value: string, extra = '') =>
    `<div class="rf-f ${extra}"><label>${label}</label>${value ? `<b class="rf-v">${esc(value)}</b>` : '<i class="rf-line"></i>'}</div>`;

const renderForm = (s: FormSheet, o: FormOptions) => {
    const L = o.layout;
    const compact = L.id === 'quarter';
    const qr = o.showQr && s.qr;
    const rows = Array.from({ length: L.lines }, (_, i) => `<div class="rf-row"><span class="n">${i + 1}</span><span class="d"></span><span class="q"></span><span class="u"></span></div>`).join('');

    const qrBlock = qr
        ? `<div class="rf-qr"><img src="${s.qr}" alt="QR Code da consulta de estoque" style="width:${L.qr}mm;height:${L.qr}mm"/>
             <div class="rf-qr-t"><b>Ver o estoque</b><span>Aponte a câmera do celular para ver o que o almoxarifado tem disponível. Só consulta — o pedido é feito nesta folha.</span></div></div>`
        : '';

    const almox = compact
        ? `<div class="rf-almox"><b>Almoxarifado</b> Protocolo <i class="rf-line"></i> Recebido por <i class="rf-line"></i></div>`
        : `<div class="rf-almox"><b>Uso do almoxarifado</b>
             <div class="rf-f"><label>Protocolo</label><i class="rf-line"></i></div>
             <div class="rf-f"><label>Recebido por</label><i class="rf-line"></i><label>em</label><i class="rf-line short"></i></div></div>`;

    const stub = o.showStub
        ? `<div class="rf-cut"><span>Recorte aqui · canhoto do solicitante (guarde para acompanhar o pedido)</span></div>
           <div class="rf-stub">
             <div class="rf-f"><label>Setor</label>${s.sectorName ? `<b class="rf-v">${esc(s.sectorName)}</b>` : '<i class="rf-line"></i>'}</div>
             <div class="rf-f"><label>Nome</label><i class="rf-line"></i></div>
             <div class="rf-f"><label>Data</label><i class="rf-line short"></i><label>Protocolo</label><i class="rf-line short"></i></div>
           </div>`
        : '';

    return `<div class="rf rf-${L.id}" style="font-size:${L.fs}pt">
      <div class="rf-head">
        ${o.logoUrl ? `<img class="rf-logo" src="${esc(o.logoUrl)}" alt="CAB" style="height:${L.logo}mm"/>` : ''}
        <div class="rf-title"><b>Pedido de material</b><span>Almoxarifado · Colégio Americano Batista</span></div>
        <div class="rf-date"><label>Data</label> <i>___/___/______</i></div>
      </div>
      <div class="rf-fields">
        ${field('Setor', s.sectorName)}
        ${field('Solicitante', '')}
        ${field('Contato / ramal', '')}
      </div>
      <div class="rf-note"><b>Retirada dos materiais:</b> apenas às ${esc(o.pickupText || RETIRADA_DIAS)}.</div>
      <div class="rf-table">
        <div class="rf-th"><span class="n">Nº</span><span class="d">Material (nome ou descrição)</span><span class="q">Qtd.</span><span class="u">Unid.</span></div>
        ${rows}
      </div>
      <div class="rf-foot">${qrBlock}${almox}</div>
      ${stub}
    </div>`;
};

export const FORM_CSS = `
*{box-sizing:border-box;margin:0;padding:0}
body{background:#fff;font-family:Arial,Helvetica,sans-serif;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.page{position:relative;overflow:hidden;background:#fff;page-break-after:always;break-after:page}
.page:last-child{page-break-after:auto;break-after:auto}
.cell{position:absolute;overflow:hidden}
.cell.outline{outline:0.2mm dashed #9ca3af;outline-offset:1.5mm}
.rf{width:100%;height:100%;display:flex;flex-direction:column;gap:1.6mm;padding:1mm}
.rf-head{display:flex;align-items:center;gap:2.5mm;border-bottom:.6mm solid #9a3412;padding-bottom:1.5mm}
.rf-logo{width:auto;flex-shrink:0}
.rf-title{display:flex;flex-direction:column;min-width:0;flex:1}
.rf-title b{font-size:1.45em;font-weight:900;text-transform:uppercase;line-height:1.05;letter-spacing:.02em}
.rf-title span{font-size:.78em;color:#444;margin-top:.4mm}
.rf-date{font-size:.85em;white-space:nowrap;align-self:flex-end}
.rf-date label{font-weight:700}.rf-date i{font-style:normal;letter-spacing:.05em}
.rf-fields{display:flex;flex-direction:column;gap:1.8mm}
.rf-f{display:flex;align-items:flex-end;gap:1.5mm;min-height:5.2mm;min-width:0}
.rf-f label{font-size:.8em;font-weight:700;white-space:nowrap;color:#222}
.rf-v{flex:1;min-width:0;border-bottom:.25mm solid #000;font-size:1.05em;font-weight:900;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;padding-bottom:.3mm}
.rf-line{flex:1;min-width:6mm;border-bottom:.25mm solid #000;height:4.4mm;display:block}
.rf-line.short{flex:0 0 22mm}
.rf-note{border:.3mm solid #9a3412;background:#fff7ed;color:#7c2d12;border-radius:1.2mm;padding:1mm 2mm;font-size:.85em;text-align:center;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.rf-note b{text-transform:uppercase;letter-spacing:.02em}
.rf-quarter .rf-note{font-size:.8em;padding:.7mm 1.4mm}
.rf-table{flex:1;min-height:0;display:flex;flex-direction:column;border:.3mm solid #111}
.rf-th,.rf-row{display:flex;min-height:0}
.rf-th{background:#1f2937;color:#fff;font-size:.72em;font-weight:700;text-transform:uppercase;letter-spacing:.03em}
.rf-th span{padding:.9mm 1.2mm}
.rf-row{flex:1;border-top:.2mm solid #6b7280}
.rf-th .n,.rf-row .n{width:7mm;flex-shrink:0;text-align:center;border-right:.2mm solid #6b7280}
.rf-th .d,.rf-row .d{flex:1;min-width:0;border-right:.2mm solid #6b7280}
.rf-th .q,.rf-row .q{width:15%;max-width:20mm;flex-shrink:0;border-right:.2mm solid #6b7280;text-align:center}
.rf-th .u,.rf-row .u{width:15%;max-width:20mm;flex-shrink:0;text-align:center}
.rf-th .n,.rf-th .d,.rf-th .q{border-right-color:#4b5563}
.rf-row .n{font-size:.7em;color:#6b7280;padding-top:.8mm}
.rf-foot{display:flex;gap:3mm;align-items:stretch}
.rf-qr{flex:1;display:flex;align-items:center;gap:2.5mm;border:.3mm solid #111;border-radius:1.5mm;padding:1.4mm 2mm;min-width:0}
.rf-qr img{flex-shrink:0;image-rendering:pixelated}
.rf-qr-t{display:flex;flex-direction:column;gap:.8mm;min-width:0;line-height:1.2}
.rf-qr-t b{font-size:1em;text-transform:uppercase}
.rf-qr-t span{font-size:.78em;color:#222}
.rf-almox{flex:1;border:.3mm dashed #555;border-radius:1.5mm;padding:1.4mm 2mm;display:flex;flex-direction:column;gap:1.8mm;min-width:0;justify-content:center}
.rf-almox>b{font-size:.75em;text-transform:uppercase;color:#444;letter-spacing:.03em}
.rf-quarter .rf-foot{flex-direction:column;gap:1.6mm}
.rf-quarter .rf-almox{flex-direction:row;align-items:flex-end;flex-wrap:nowrap;gap:1mm;font-size:.85em;padding:1mm 1.6mm}
.rf-quarter .rf-almox>b{font-size:.8em}
.rf-quarter .rf-almox .rf-line{min-width:5mm}
.rf-cut{display:flex;align-items:center;gap:2mm;border-top:.3mm dashed #111;padding-top:.8mm;margin-top:.4mm;font-size:.68em;color:#555;text-transform:uppercase;letter-spacing:.03em}
.rf-stub{display:flex;flex-wrap:wrap;gap:1.2mm 3mm;align-items:flex-end}
.rf-stub .rf-f:nth-child(1){flex:1.2 1 36%}.rf-stub .rf-f:nth-child(2){flex:2 1 48%}.rf-stub .rf-f:nth-child(3){flex:1 1 100%}
.rf-quarter .rf-stub .rf-f:nth-child(n){flex:1 1 100%}
.rf-quarter .rf-title b{font-size:1.2em}
.rf-quarter .rf-date{display:none}
`;

/** Monta as folhas: cada formulário ocupa uma célula do A4. */
export const renderFormPages = (sheets: FormSheet[], o: FormOptions) => {
    const L = o.layout;
    const perPage = L.cols * L.rows;
    const pages: string[] = [];
    for (let i = 0; i < sheets.length; i += perPage) {
        const cells = sheets.slice(i, i + perPage).map((s, idx) => {
            const col = idx % L.cols, row = Math.floor(idx / L.cols);
            const left = L.left + col * (L.w + L.gapX);
            const top = L.top + row * (L.h + L.gapY);
            return `<div class="cell${o.outline ? ' outline' : ''}" style="left:${left}mm;top:${top}mm;width:${L.w}mm;height:${L.h}mm">${renderForm(s, o)}</div>`;
        }).join('');
        pages.push(`<div class="page" style="width:${PAGE_W}mm;height:${PAGE_H}mm">${cells}</div>`);
    }
    return { html: pages.join(''), pages: pages.length, perPage };
};

export const formDocument = (bodyHtml: string, forPrint: boolean) => `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/>
<title>Formulário de pedido de material</title><style>@page{size:A4 portrait;margin:0}${FORM_CSS}
${forPrint ? '' : 'html,body{background:#e5e7eb}.page{margin:0 auto 6mm;box-shadow:0 1mm 4mm rgba(0,0,0,.25)}body{padding:6mm 0}'}</style></head>
<body>${bodyHtml}${forPrint ? '<script>window.onload=function(){setTimeout(function(){window.focus();window.print()},300)}<\/script>' : ''}</body></html>`;
