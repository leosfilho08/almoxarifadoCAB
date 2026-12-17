/**
 * Impressão sem dependências externas (antes era carregado o Tailwind da internet
 * a cada impressão, o que deixava relatórios lentos e dependentes de conexão).
 */
import logoUrl from '../logo-cab.png';

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
export { esc as escapeHtml };

export const absoluteLogo = () => new URL(logoUrl, window.location.origin).href;

export const BASE_PRINT_CSS = `
  *{box-sizing:border-box} body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:0;padding:18px;font-size:10pt}
  .hdr{display:flex;align-items:center;gap:14px;border-bottom:2px solid #9a3412;padding-bottom:10px;margin-bottom:12px}
  .hdr img{height:54px}
  .hdr h1{font-size:15pt;margin:0;text-transform:uppercase;color:#111}
  .hdr .sub{font-size:9pt;color:#444;margin-top:2px}
  .hdr .meta{margin-left:auto;text-align:right;font-size:8pt;color:#555}
  table{width:100%;border-collapse:collapse;margin-top:8px}
  th{background:#1f2937;color:#fff;font-size:7.5pt;text-transform:uppercase;padding:6px 5px;border:1px solid #1f2937;text-align:left}
  td{border:1px solid #d1d5db;padding:4px 5px;font-size:8.5pt;vertical-align:top}
  tbody tr:nth-child(even) td{background:#f7f7f8}
  .r{text-align:right}.c{text-align:center}.b{font-weight:bold}
  /* table-row-group evita que o navegador repita o total em TODAS as páginas:
     o rodapé passa a sair uma única vez, ao final da última página */
  @page{@bottom-right{content:"Página " counter(page) " de " counter(pages);font:8pt Arial,sans-serif;color:#6b7280}}
  tfoot{display:table-row-group}
  tfoot td{background:#fff7ed;font-weight:bold;border-top:2px solid #9a3412}
  tbody tr{page-break-inside:avoid}
  .kpis{display:flex;gap:8px;margin:8px 0}
  .kpi{flex:1;border:1px solid #e5e7eb;border-radius:6px;padding:6px 8px}
  .kpi small{display:block;font-size:7pt;color:#666;text-transform:uppercase}
  .kpi strong{font-size:12pt}
  h2{font-size:11pt;margin:16px 0 4px;color:#9a3412;text-transform:uppercase}
  .foot{margin-top:14px;font-size:7.5pt;color:#777;border-top:1px solid #ddd;padding-top:6px;display:flex;justify-content:space-between}
  .sign{display:flex;gap:40px;margin-top:60px}.sign div{flex:1;text-align:center;border-top:1px solid #444;padding-top:4px;font-size:8.5pt}
  thead{display:table-header-group} tr{page-break-inside:avoid}
  @media print{body{padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
`;

interface PrintOptions { title: string; subtitle?: string; landscape?: boolean; extraCss?: string; bodyHtml: string; }

export const reportHeader = (title: string, subtitle = '') => `
  <div class="hdr"><img src="${absoluteLogo()}" alt="CAB"/><div><h1>${esc(title)}</h1><div class="sub">${esc(subtitle)}</div></div>
  <div class="meta">GAP · Gestão de Almoxarifado e Patrimônio<br/>Colégio Americano Batista<br/>Emissão: ${new Date().toLocaleString('pt-BR')}</div></div>`;

export const printHtml = ({ title, subtitle, landscape, extraCss = '', bodyHtml }: PrintOptions) => {
    const w = window.open('', '_blank');
    if (!w) {
        alert('Não foi possível abrir a janela de impressão. Libere pop-ups para este site.');
        return;
    }
    w.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/><title>${esc(title)}</title>
      <style>@page{size:A4 ${landscape ? 'landscape' : 'portrait'};margin:10mm}${BASE_PRINT_CSS}${extraCss}</style></head>
      <body>${bodyHtml}<script>window.onload=function(){setTimeout(function(){window.focus();window.print();},150)}<\/script></body></html>`);
    w.document.close();
};

/** Tabela genérica para relatórios. `align` por coluna: 'l' | 'r' | 'c'. */
export const htmlTable = (headers: string[], rows: (string | number)[][], opts: { align?: string[]; footer?: (string | number)[] } = {}) => {
    const cls = (i: number) => (opts.align?.[i] === 'r' ? 'r' : opts.align?.[i] === 'c' ? 'c' : '');
    return `<table><thead><tr>${headers.map((h, i) => `<th class="${cls(i)}">${esc(h)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td class="${cls(i)}">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody>
    ${opts.footer ? `<tfoot><tr>${opts.footer.map((c, i) => `<td class="${cls(i)}">${esc(c)}</td>`).join('')}</tr></tfoot>` : ''}</table>`;
};

export const printReport = (title: string, subtitle: string, headers: string[], rows: (string | number)[][], opts: { align?: string[]; footer?: (string | number)[]; landscape?: boolean; before?: string } = {}) =>
    printHtml({
        title, subtitle, landscape: opts.landscape ?? true,
        // Sem colunas (ex.: Kardex de vários produtos, que monta as próprias tabelas), não imprime tabela vazia
        bodyHtml: `${reportHeader(title, subtitle)}${opts.before || ''}${headers.length ? htmlTable(headers, rows, opts) : ''}
          <div class="foot"><span>Colégio Americano Batista — CNPJ 10.981.876/0001-10</span><span>${headers.length ? `${rows.length} registro(s)` : ''}</span></div>`,
    });

/** CSV com BOM e ";" (abre corretamente no Excel em português). */
export const downloadCSV = (filename: string, headers: string[], rows: (string | number)[][], footer?: (string | number)[]) => {
    const line = (r: (string | number)[]) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';');
    const content = [line(headers), ...rows.map(line), ...(footer ? ['', line(footer)] : [])].join('\r\n');
    const blob = new Blob(['\ufeff' + content], { type: 'text/csv;charset=utf-8;' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `${filename}_${new Date().toISOString().slice(0, 10)}.csv` });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

/** Formata número para CSV em padrão brasileiro. */
export const csvNum = (n: number, digits = 2) => (Number(n) || 0).toFixed(digits).replace('.', ',');


/**
 * Exporta para Excel de verdade (.xlsx): acentos e números corretos, colunas com largura,
 * cabeçalho em negrito e congelado. A biblioteca é carregada só quando alguém exporta.
 * Valores numéricos devem vir como número (não como texto formatado) para o Excel somar.
 */
export const downloadXLSX = async (
    nome: string, cabecalho: string[], linhas: (string | number | null)[][], rodape?: (string | number | null)[], titulo?: string,
) => {
    const XLSX = await import('xlsx');
    const dados: any[][] = [];
    if (titulo) dados.push([titulo], []);
    dados.push(cabecalho, ...linhas);
    if (rodape) dados.push([], rodape);
    const ws = XLSX.utils.aoa_to_sheet(dados);
    ws['!cols'] = cabecalho.map((c, i) => ({ wch: Math.min(60, Math.max(c.length + 2, ...linhas.slice(0, 300).map((l) => String(l[i] ?? '').length + 2))) }));
    const linhaCabecalho = titulo ? 2 : 0;
    ws['!freeze'] = { xSplit: 0, ySplit: linhaCabecalho + 1 } as any;
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: linhaCabecalho, c: 0 }, e: { r: linhaCabecalho + linhas.length, c: cabecalho.length - 1 } }) };
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Relatório');
    XLSX.writeFile(wb, `${nome.replace(/[^\w\-]+/g, '_')}.xlsx`);
};
