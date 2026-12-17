import { printHtml, escapeHtml as esc } from './print';
import { brl, dateTimeBR } from './format';

/**
 * Espelho da nota fiscal para conferência e arquivo físico, montado a partir do XML.
 * NÃO é o DANFE oficial (layout fixo da Receita): serve para ler e conferir a compra.
 */
const filho = (el: Element | null | undefined, nome: string): Element | null => {
    if (!el) return null;
    for (const c of Array.from(el.children)) if (c.localName === nome) return c;
    return null;
};
const caminho = (el: Element | null | undefined, ...nomes: string[]): Element | null => nomes.reduce<Element | null>((acc, n) => filho(acc, n), el || null);
const texto = (el: Element | null | undefined, ...nomes: string[]) => (caminho(el, ...nomes)?.textContent || '').trim();
const numero = (v: string) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
const cnpjFmt = (d: string) => (d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : d.length === 11 ? d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4') : d);
const endereco = (e: Element | null) => (e ? [texto(e, 'xLgr'), texto(e, 'nro'), texto(e, 'xBairro'), `${texto(e, 'xMun')}${texto(e, 'UF') ? '/' + texto(e, 'UF') : ''}`, texto(e, 'CEP')].filter(Boolean).join(', ') : '');
const chaveFmt = (c: string) => c.replace(/(\d{4})(?=\d)/g, '$1 ');

export const montarEspelhoNfe = (xml: string): { titulo: string; subtitulo: string; html: string } => {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('O XML desta nota não pôde ser lido.');
    const inf = doc.getElementsByTagName('infNFe')[0] || null;
    if (!inf) throw new Error('O XML não tem os dados da nota (infNFe).');
    const ide = filho(inf, 'ide'), emit = filho(inf, 'emit'), dest = filho(inf, 'dest'), tot = caminho(inf, 'total', 'ICMSTot');
    const chave = (inf.getAttribute('Id') || '').replace(/\D/g, '');
    const itens = Array.from(inf.children).filter((c) => c.localName === 'det').map((det) => {
        const p = filho(det, 'prod');
        return [esc(texto(p, 'cProd')), esc(texto(p, 'xProd')), esc(texto(p, 'NCM')), esc(texto(p, 'uCom')),
            numero(texto(p, 'qCom')).toLocaleString('pt-BR', { maximumFractionDigits: 4 }), brl(numero(texto(p, 'vUnCom')), 4), brl(numero(texto(p, 'vProd')))];
    });
    const dh = texto(ide, 'dhEmi') || texto(ide, 'dEmi');
    const linhas = itens.map((l) => `<tr>${l.map((c, i) => `<td${i >= 4 ? ' style="text-align:right"' : ''}>${c}</td>`).join('')}</tr>`).join('');
    const info = texto(caminho(inf, 'infAdic') as Element, 'infCpl');
    const html = `
      <div style="border:1px solid #999;padding:6px 8px;margin-bottom:6px"><b>Emitente:</b> ${esc(texto(emit, 'xNome'))} — CNPJ ${esc(cnpjFmt(texto(emit, 'CNPJ')))}${texto(emit, 'IE') ? ' · IE ' + esc(texto(emit, 'IE')) : ''}<br/><span style="color:#555">${esc(endereco(filho(emit, 'enderEmit')))}</span></div>
      <div style="border:1px solid #999;padding:6px 8px;margin-bottom:6px"><b>Nota nº ${esc(texto(ide, 'nNF'))}</b> · Série ${esc(texto(ide, 'serie'))} · Emissão ${esc(dh ? dateTimeBR(dh) : '')}${texto(ide, 'natOp') ? ' · ' + esc(texto(ide, 'natOp')) : ''}<br/><span style="font-size:11px">Chave de acesso: <b>${esc(chaveFmt(chave))}</b></span></div>
      <div style="border:1px solid #999;padding:6px 8px;margin-bottom:8px"><b>Destinatário:</b> ${esc(texto(dest, 'xNome'))} — ${esc(cnpjFmt(texto(dest, 'CNPJ') || texto(dest, 'CPF')))}<br/><span style="color:#555">${esc(endereco(filho(dest, 'enderDest')))}</span></div>
      <table><thead><tr><th>Cód.</th><th>Descrição</th><th>NCM</th><th>Un.</th><th style="text-align:right">Qtd.</th><th style="text-align:right">Vl. unit.</th><th style="text-align:right">Vl. total</th></tr></thead><tbody>${linhas}</tbody></table>
      <div style="margin-top:8px;text-align:right"><span>Produtos: <b>${brl(numero(texto(tot, 'vProd')))}</b></span> · <span>Frete: <b>${brl(numero(texto(tot, 'vFrete')))}</b></span> · <span>Desconto: <b>${brl(numero(texto(tot, 'vDesc')))}</b></span> · <span style="font-size:14px">Total da nota: <b>${brl(numero(texto(tot, 'vNF')))}</b></span></div>
      ${info ? `<p style="margin-top:8px;font-size:11px"><b>Informações complementares:</b> ${esc(info)}</p>` : ''}
      <p style="margin-top:14px;font-size:10px;color:#666">Espelho gerado pelo GAP a partir do XML da nota para conferência. Não substitui o DANFE oficial; o documento válido é o XML autorizado pela Receita.</p>`;
    return { titulo: `Espelho da NF-e ${texto(ide, 'nNF')}`, subtitulo: `${texto(emit, 'xNome')} · chave ${chave}`, html };
};

export const imprimirEspelhoNfe = (xml: string) => {
    const e = montarEspelhoNfe(xml);
    printHtml({ title: e.titulo, subtitle: e.subtitulo, bodyHtml: `<div style="font-size:12px">${e.html}</div>` });
};
