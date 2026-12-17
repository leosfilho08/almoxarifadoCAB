/**
 * Cartaz do setor (A5, com timbrado) para colar na parede: QR Code do pedido pelo celular
 * e o aviso, em vermelho, dos dias de retirada.
 */
import { RETIRADA_DIAS } from './pickupDays';

export const POSTER_CSS = `
html,body{margin:0;padding:0;background:#fff}
body{font-family:Arial,Helvetica,sans-serif;color:#111;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.pst{position:relative;width:148mm;height:210mm;overflow:hidden;display:flex;flex-direction:column;background:#fff}
.pst-head{display:flex;align-items:center;gap:4mm;padding:6mm 9mm 3.5mm;border-bottom:1.1mm solid #9a3412}
.pst-head img{height:15mm;width:auto}
.pst-head b{display:block;font-size:12.5pt;letter-spacing:.06em;text-transform:uppercase;color:#111;line-height:1.1}
.pst-head span{display:block;font-size:8.5pt;color:#9a3412;font-weight:700;letter-spacing:.05em;text-transform:uppercase;margin-top:.8mm}
.pst-body{flex:1;display:flex;flex-direction:column;align-items:center;text-align:center;padding:4.5mm 9mm 0}
.pst-title{font-size:21pt;font-weight:900;line-height:1.05}
.pst-sub{font-size:10.5pt;color:#333;margin-top:1mm}
.pst-red{margin-top:4.5mm;width:100%;background:#b91c1c;color:#fff;border-radius:2mm;padding:2.2mm 3mm;box-shadow:inset 0 0 0 .5mm #7f1d1d}
.pst-red small{display:block;font-size:8.5pt;font-weight:700;letter-spacing:.14em;text-transform:uppercase;opacity:.95}
.pst-red strong{display:block;font-size:15.5pt;font-weight:900;text-transform:uppercase;line-height:1.1;margin-top:.6mm}
.pst-qr{margin-top:5mm;width:68mm;height:68mm;image-rendering:pixelated}
.pst-sector{margin-top:4mm;font-weight:900;line-height:1.1}
.pst-steps{margin-top:4.5mm;text-align:left;font-size:9.5pt;line-height:1.5;padding-left:5mm}
.pst-note{margin-top:3.5mm;font-size:8pt;color:#555;line-height:1.3}
.pst-url{margin-top:1.6mm;font-size:6.5pt;color:#9ca3af;word-break:break-all}
.pst-foot{border-top:.4mm solid #d1d5db;padding:2.2mm 9mm 3.5mm;text-align:center;font-size:7pt;color:#6b7280;letter-spacing:.02em}
`;

export type PerSheet = 1 | 2 | 4;

export const SHEET_OPTIONS: { value: PerSheet; label: string; hint: string }[] = [
    { value: 1, label: '1', hint: '1 por folha · A5 (tamanho cheio)' },
    { value: 2, label: '2', hint: '2 por folha · A4 deitada, cada cartaz em A5' },
    { value: 4, label: '4', hint: '4 por folha · A4 em pé, cartazes reduzidos (A6)' },
];

/** Geometria de cada formato: folha, célula de um cartaz (mm) e escala do cartaz de 148x210. */
const GEO: Record<PerSheet, { page: string; sw: number; sh: number; cw: number; ch: number; scale: number; cols: number }> = {
    1: { page: 'A5 portrait', sw: 148, sh: 210, cw: 148, ch: 210, scale: 1, cols: 1 },
    2: { page: 'A4 landscape', sw: 297, sh: 210, cw: 148.5, ch: 210, scale: 1, cols: 2 },
    4: { page: 'A4 portrait', sw: 210, sh: 297, cw: 105, ch: 148.5, scale: 148.5 / 210, cols: 2 },
};

export const posterSheetsCss = (per: PerSheet) => {
    const g = GEO[per];
    return `${POSTER_CSS}
@page{size:${g.page};margin:0}
.sheet{display:flex;flex-wrap:wrap;width:${g.sw}mm;height:${g.sh}mm;overflow:hidden;page-break-after:always;break-after:page}
.sheet:last-child{page-break-after:auto;break-after:auto}
.pcell{position:relative;width:${g.cw}mm;height:${g.ch}mm;overflow:hidden;flex:0 0 auto}
.pcell .pst{transform:scale(${g.scale.toFixed(5)});transform-origin:0 0}
${per > 1 ? '.pcell{outline:.2mm dashed #9ca3af;outline-offset:-.2mm}' : ''}`;
};

/** Distribui os cartazes (HTML de cada um) em folhas: 1, 2 ou 4 por folha. */
export const renderPosterSheets = (posters: string[], per: PerSheet) => {
    const sheets: string[] = [];
    for (let i = 0; i < posters.length; i += per) {
        sheets.push(`<div class="sheet">${posters.slice(i, i + per).map((p) => `<div class="pcell">${p}</div>`).join('')}</div>`);
    }
    return { html: sheets.join(''), pages: sheets.length };
};

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** Nome do setor encolhe conforme o tamanho para nunca estourar a largura do A5. */
export const sectorFontPt = (name: string) => (name.length > 40 ? 11.5 : name.length > 28 ? 13.5 : name.length > 18 ? 16 : 19);

export const renderSectorPoster = (o: { sectorName: string; qr: string; url: string; logoUrl: string; pickupText?: string }) => `
<div class="pst">
  <div class="pst-head"><img src="${esc(o.logoUrl)}" alt="CAB"/><div><b>Colégio Americano Batista</b><span>Almoxarifado · Pedido de material</span></div></div>
  <div class="pst-body">
    <div class="pst-title">Precisa de material?</div>
    <div class="pst-sub">Aponte a câmera do celular para o código</div>
    <div class="pst-red" data-testid="cartaz-retirada"><small>Retirada dos materiais</small><strong>Apenas ${esc(o.pickupText || RETIRADA_DIAS)}</strong></div>
    <img class="pst-qr" src="${o.qr}" alt="QR Code do pedido"/>
    <div class="pst-sector" style="font-size:${sectorFontPt(o.sectorName)}pt">Setor: ${esc(o.sectorName)}</div>
    <ol class="pst-steps"><li>Escaneie o código — não precisa de senha</li><li>Escolha os materiais e a quantidade</li><li>Escreva seu nome e envie</li></ol>
    <div class="pst-note">Você recebe um número de protocolo. O almoxarifado avisa quando o pedido estiver liberado.</div>
    <div class="pst-url">${esc(o.url)}</div>
  </div>
  <div class="pst-foot">Rua Dom Bosco, 1308 · Boa Vista · Recife-PE · americanobatista.com.br</div>
</div>`;
