import { escapeHtml as esc, htmlTable, printHtml, reportHeader } from './print';
import { dateBR, dateTimeBR } from './format';
import type { Term } from './api';

/** Página A4 do termo de responsabilidade, com a assinatura colhida na tela (ou linha para assinar). */
export const termHtml = (t: Term) => {
    const assinado = t.signedAt && t.signature?.startsWith('data:image/png;base64,');
    return `${reportHeader('Termo de responsabilidade', `${t.number} · ${t.type === 'responsavel' ? 'Responsável' : 'Sala'}: ${t.holderName}`)}
      <p class="decl">${esc(t.declaration)}</p>
      ${htmlTable(['Etiqueta', 'Descrição do bem', 'Qtd.', 'Situação'], t.items.map((i) => [i.tagNumber, i.name, i.quantity, i.status]), { align: ['l', 'l', 'r', 'l'] })}
      <p>Total: <b>${t.items.reduce((s, i) => s + (i.quantity || 1), 0)}</b> bem(ns). Recife, ${esc(dateBR(t.signedAt || t.createdAt))}.</p>
      <div class="assinaturas">
        <div>${assinado ? `<img src="${esc(t.signature)}" alt="assinatura"/>` : ''}<span>${esc(t.signerName || (t.type === 'responsavel' ? t.holderName : 'Responsável pela sala'))}${assinado ? `<br/><small>Assinado na tela em ${esc(dateTimeBR(t.signedAt!))}</small>` : ''}</span></div>
        <div><span>${esc(t.createdByName || 'Patrimônio')}<br/><small>Colégio Americano Batista</small></span></div>
      </div>`;
};

export const printTerm = (t: Term) => printHtml({
    title: t.number,
    extraCss: '.decl{font-size:10pt;line-height:1.5;text-align:justify}.assinaturas{display:flex;gap:40px;margin-top:40px;page-break-inside:avoid}.assinaturas>div{flex:1;display:flex;flex-direction:column;justify-content:flex-end;text-align:center}.assinaturas img{max-height:80px;max-width:100%;object-fit:contain;margin:0 auto}.assinaturas span{border-top:1px solid #444;padding-top:4px;font-size:9pt}',
    bodyHtml: termHtml(t),
});
