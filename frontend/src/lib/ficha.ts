/**
 * Geração da "Ficha de Identificação e Inventário do Setor" — mesmo layout da
 * ficha_patrimonial_4.html, agora alimentada pelos dados do sistema.
 */
import logoUrl from '../logo-cab.png';
import { escapeHtml as esc } from './print';

export interface FichaItem { etiqueta: string; descricao: string; notaFiscal: string; classificacao: string; valor: number; foto?: string; }
export interface FichaGroup { nome: string; localizacao: string; responsavel: string; itens: FichaItem[]; foto?: string; }
export interface FichaOptions { gerente: string; itensPorPagina?: number; mostrarValor?: boolean; mostrarFoto?: boolean; }

const brl = (v: number) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const hoje = () => new Date().toLocaleDateString('pt-BR');

export const FICHA_CSS = `
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
body{font-family:Arial,Helvetica,sans-serif;font-size:12px;background:#fff;color:#111}
.ficha{background:#fff;border:1px solid #999;margin:0 auto 24px;max-width:190mm;page-break-after:always;break-after:page}
.ficha:last-child{page-break-after:auto;break-after:auto}
.cab{display:flex;align-items:stretch;border-bottom:2px solid #333}
.cab-logo{width:64px;min-width:64px;border-right:2px solid #333;display:flex;align-items:center;justify-content:center;padding:4px}
.cab-logo img{width:56px;height:56px;object-fit:contain}
.cab-titulo{flex:1;padding:6px 10px;border-right:2px solid #333;background:#f5f5f5}
.inst{font-size:11px;font-weight:bold;color:#333;text-transform:uppercase}
.subtit{font-size:13px;font-weight:bold;color:#111;text-transform:uppercase;line-height:1.2}
.cab-meta{width:190px;min-width:190px}
.meta-row{padding:4px 8px;font-size:10px;border-bottom:1px solid #ccc;line-height:1.4}.meta-row:last-child{border-bottom:none}
.meta-label{font-weight:bold;color:#555}
.sec-titulo{background:#1a1a1a;color:#fff;text-align:center;font-weight:bold;font-size:11px;letter-spacing:1px;text-transform:uppercase;padding:5px}
.dados-setor{width:100%;border-collapse:collapse}
.dados-setor td{border:1px solid #ccc;padding:5px 8px;font-size:11px}
.rotulo{background:#f0f0f0;font-weight:bold;white-space:nowrap;width:200px;font-size:10px;text-transform:uppercase;color:#444}
.area-foto{border:1px solid #ccc;min-height:130px;display:flex;align-items:center;justify-content:center;background:#fafafa;color:#aaa;font-size:11px;font-weight:bold}
.area-foto img{max-width:100%;max-height:200px}
.tab-itens{width:100%;border-collapse:collapse}
.tab-itens th{background:#2c2c2c;color:#fff;font-size:9px;font-weight:bold;text-align:center;text-transform:uppercase;padding:5px 4px;border:1px solid #555}
.tab-itens td{border:1px solid #ccc;padding:4px 5px;font-size:10px;vertical-align:middle}
.tab-itens tr:nth-child(even) td{background:#f7f9fc}
.foto-bem{display:block;width:38px;height:38px;object-fit:cover;border:1px solid #ccc;border-radius:3px;margin:0 auto}
.sem-foto{display:block;width:38px;height:38px;border:1px dashed #ccc;border-radius:3px;margin:0 auto}
.c{text-align:center}.r{text-align:right}
.total-bar{background:#1a3560;color:#fff;display:flex;justify-content:space-between;padding:5px 10px;font-size:11px;font-weight:bold}
.assinaturas{display:flex;border-top:2px solid #1a3560;margin-top:2px}
.assin-bloco{flex:1;padding:14px 16px 10px;border-right:1px solid #ccc;display:flex;flex-direction:column;align-items:center}
.assin-bloco:last-child{border-right:none}
.assin-linha{width:85%;border-bottom:1px solid #333;margin-bottom:5px;min-height:38px}
.assin-nome{font-size:10px;text-align:center;min-height:13px}
.assin-cargo{font-size:9px;color:#555;text-align:center;font-weight:bold;text-transform:uppercase}
.assin-data{font-size:9px;color:#888;text-align:center;margin-top:2px}
.rodape{display:flex;justify-content:space-between;border-top:1px solid #ccc;padding:6px 10px;font-size:10px;color:#555;background:#f9f9f9}
.rodape strong{color:#1a3560}
@media print{@page{size:A4;margin:10mm}body{-webkit-print-color-adjust:exact;print-color-adjust:exact}.ficha{border:1px solid #999;max-width:none}}
`;

export const buildFichaHtml = (g: FichaGroup, opts: FichaOptions) => {
    // Com foto na linha o corpo da página fica mais alto: cabem menos itens por folha.
    const porPagina = opts.itensPorPagina || (opts.mostrarFoto ? 12 : 20);
    const paginas: FichaItem[][] = [];
    for (let i = 0; i < g.itens.length; i += porPagina) paginas.push(g.itens.slice(i, i + porPagina));
    if (!paginas.length) paginas.push([]);
    const total = g.itens.reduce((s, i) => s + (i.valor || 0), 0);
    const logo = new URL(logoUrl, window.location.origin).href;

    return paginas.map((pg, idx) => {
        const n = idx + 1, t = paginas.length;
        const first = n === 1, last = n === t;
        const linhas = pg.map((it, i) => `<tr>
            ${opts.mostrarFoto ? `<td class="c">${it.foto ? `<img class="foto-bem" src="${esc(new URL(it.foto, window.location.origin).href)}" alt=""/>` : '<span class="sem-foto"></span>'}</td>` : ''}
            <td class="c">${(n - 1) * porPagina + i + 1}</td><td class="c"><b>${esc(it.etiqueta)}</b></td><td>${esc(it.descricao)}</td>
            <td class="c">${esc(it.notaFiscal || '0')}</td><td style="font-size:9px">${esc(it.classificacao)}</td>
            ${opts.mostrarValor ? `<td class="r">${brl(it.valor)}</td>` : ''}</tr>`).join('');
        return `<div class="ficha">
          <div class="cab">
            <div class="cab-logo"><img src="${logo}" alt="CAB"/></div>
            <div class="cab-titulo"><div class="inst">Unidade de Gestão Patrimonial</div><div class="subtit">Ficha de Identificação e<br/>Inventário do Setor</div></div>
            <div class="cab-meta">
              <div class="meta-row"><span class="meta-label">Ficha nº:</span> ${String(n).padStart(2, '0')} / ${String(t).padStart(2, '0')}</div>
              <div class="meta-row"><span class="meta-label">Local:</span> ${esc(g.nome)}</div>
              <div class="meta-row"><span class="meta-label">Data de Emissão:</span> ${hoje()}</div>
              <div class="meta-row"><span class="meta-label">Total de Bens:</span> ${g.itens.length}</div>
            </div>
          </div>
          ${first ? `<div class="sec-titulo">Dados do Setor</div>
          <table class="dados-setor">
            <tr><td class="rotulo">Nome do Setor:</td><td><strong>${esc(g.nome)}</strong></td></tr>
            <tr><td class="rotulo">Localização Exata (Sala/Andar/Prédio):</td><td>${esc(g.localizacao)}</td></tr>
            <tr><td class="rotulo">Responsável do Setor:</td><td>${esc(g.responsavel) || '&nbsp;'}</td></tr>
          </table>
          <div class="sec-titulo">Imagem Geral do Setor (Visão do Espaço)</div>
          <div class="area-foto">${g.foto ? `<img src="${g.foto}" alt="Foto do setor"/>` : 'IMAGEM GERAL DO SETOR'}</div>` : ''}
          <div class="sec-titulo">Descrição Detalhada dos Itens no Setor${t > 1 ? ` — Página ${n} de ${t}` : ''}</div>
          <table class="tab-itens"><thead><tr>
            ${opts.mostrarFoto ? '<th style="width:46px">Foto</th>' : ''}<th style="width:32px">Nº<br/>Item</th><th style="width:62px">Código<br/>Patrimônio<br/>(Etiqueta)</th><th>Nome / Descrição do Bem</th>
            <th style="width:72px">Nota<br/>Fiscal</th><th style="width:140px">Classificação Contábil</th>${opts.mostrarValor ? '<th style="width:80px">Valor</th>' : ''}
          </tr></thead><tbody>${linhas}</tbody></table>
          ${last ? `<div class="total-bar"><span>Total de itens no setor: <strong>${g.itens.length}</strong></span><span>Valor Total do Acervo: <strong>${brl(total)}</strong></span></div>
          <div class="assinaturas">
            <div class="assin-bloco"><div class="assin-linha"></div><div class="assin-nome">${esc(g.responsavel)}</div><div class="assin-cargo">Responsável pelo Setor</div><div class="assin-data">Data: ______ / ______ / __________</div></div>
            <div class="assin-bloco"><div class="assin-linha"></div><div class="assin-nome">${esc(opts.gerente)}</div><div class="assin-cargo">Gerente Administrativa Financeira</div><div class="assin-data">Data: ______ / ______ / __________</div></div>
          </div>` : ''}
          <div class="rodape"><span>Colégio Americano Batista — CNPJ 10.981.876/0001-10</span><span>Emitido em ${hoje()} &nbsp;|&nbsp; <strong>${esc(g.nome)}</strong></span></div>
        </div>`;
    }).join('');
};

export const printFichas = (groups: FichaGroup[], opts: FichaOptions) => {
    const w = window.open('', '_blank');
    if (!w) { alert('Libere pop-ups para imprimir as fichas.'); return; }
    w.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/><title>Fichas patrimoniais (${groups.length})</title><style>${FICHA_CSS}</style></head>
      <body>${groups.map((g) => buildFichaHtml(g, opts)).join('')}<script>window.onload=function(){setTimeout(function(){window.focus();window.print()},250)}<\/script></body></html>`);
    w.document.close();
};

/** CSS da ficha restrito ao contêiner de pré-visualização (não afeta o restante do sistema). */
export const FICHA_PREVIEW_CSS = FICHA_CSS
    .replace(/@media print\{[\s\S]*$/, '')
    .replace(/\*,\*::before,\*::after\{[^}]*\}/, '.ficha-preview *{box-sizing:border-box}')
    .replace(/body\{[^}]*\}/, '.ficha-preview{font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#111;background:#fff}')
    .replace(/(^|\})\s*([^{}@]+)\{/g, (m, brace, sel) => {
        if (sel.trim().startsWith('.ficha-preview')) return m;
        return `${brace}${sel.split(',').map((s: string) => `.ficha-preview ${s.trim()}`).join(',')}{`;
    });
