import { escapeHtml as esc, htmlTable, printHtml, reportHeader } from './print';
import { brl, dateBR, dateTimeBR } from './format';
import { planSummary, planSvg } from './floorPlan';
import { schoolPlans } from './schoolPlan';
import { serviceType } from './serviceTypes';
import type { ServiceReport } from './api';

const dia = (d?: string) => (d ? dateBR(d, { timeZone: 'UTC' }) : '-');
const png = (s?: string) => (s && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s) ? s : '');

/** Mesma estrutura para qualquer serviço: identificação, resumo, checklist, itens, pendências, fotos e assinaturas. */
export const serviceHtml = (r: ServiceReport) => {
    const t = serviceType(r.type);
    const nome = r.type === 'outro' ? r.title || t.label : t.label;
    const situacao = r.status === 'Finalizado' ? '' : ` · ${r.status.toUpperCase()}`;
    const campos: [string, string][] = [
        ['Data do serviço', dia(r.serviceDate)], ['Próximo previsto', dia(r.nextDate)],
        ['Local / área', r.place || '-'], ['Acompanhado por', r.follower || '-'],
        ['Empresa / prestador', r.company || '-'], ['CNPJ / CPF', r.companyDoc || '-'],
        ['Técnico responsável', r.technician || '-'], ['Registro profissional', r.technicianDoc || '-'],
        ['Telefone', r.phone || '-'], ['Nota fiscal / recibo', r.invoice || '-'],
        ['Laudo / ART / certificado', r.certificate || '-'], ['Valor', r.cost ? brl(r.cost) : '-'],
    ];
    // sem o backup do mapa, a planta sai pelas salas escritas no campo "Local"
    const salas = r.type === 'climatizacao' && !r.plans?.length ? schoolPlans(r.items) : null;
    const conta = (res: string) => r.checklist.filter((c) => c.result === res).length;
    const fotos = r.photos.filter((f) => png(f.image));
    const assinatura = (img: string | undefined, nomeAss: string, papel: string) =>
        `<div>${png(img) ? `<img src="${png(img)}" alt="assinatura"/>` : ''}<span>${esc(nomeAss)}<br/><small>${esc(papel)}</small></span></div>`;
    const secao = (titulo: string, corpo: string) => (corpo ? `<h2>${esc(titulo)}</h2>${corpo}` : '');
    return `${reportHeader(`Relatório de serviço · ${nome}`, `${r.number}${r.title && r.type !== 'outro' ? ` · ${r.title}` : ''}${situacao}`)}
      <table class="ident"><tbody>${campos.reduce<string[]>((linhas, _, i) => (i % 2 ? linhas : [...linhas, `<tr>${campos.slice(i, i + 2).map(([k, v]) => `<th>${esc(k)}</th><td>${esc(v)}</td>`).join('')}</tr>`]), []).join('')}</tbody></table>
      <div class="kpis"><div class="kpi"><small>${esc(t.itemLabel)}: atendidos</small><strong>${r.items.length}</strong></div>
        <div class="kpi"><small>Checklist conforme</small><strong>${conta('Conforme')} de ${r.checklist.length}</strong></div>
        <div class="kpi"><small>Não conformes</small><strong>${conta('Não conforme') + r.items.filter((i) => i.result === 'Não conforme').length}</strong></div>
        <div class="kpi"><small>Pendências</small><strong>${r.pendings.filter((p) => !p.done).length}</strong></div></div>
      ${secao('Resumo do serviço executado', r.summary ? `<p class="resumo">${esc(r.summary)}</p>` : '')}
      ${secao('Checklist de verificação', r.checklist.length ? htmlTable(['Verificação', 'Resultado', 'Observação'], r.checklist.map((c) => [c.item, c.result || 'Não respondido', c.note || ''])) : '')}
      ${secao('Itens atendidos', r.items.length ? htmlTable(['Data', t.itemLabel, 'Local', 'Descrição', 'Serviço', 'Condição', 'Observação'], r.items.map((i) => [i.date ? dia(i.date) : '', i.identification, i.location, i.description, i.service, i.result, i.note])) : '')}
      ${salas && salas.served ? secao('Mapa das salas atendidas', `<p>Em verde com ✓: salas atendidas (${salas.served}).</p>${salas.plans.map((p) => `<figure class="planta"><figcaption>${esc(p.name)}</figcaption>${planSvg({ ...p, rooms: p.rooms.map(({ id: _, ...x }) => x) })}</figure>`).join('')}`) : ''}
      ${secao('Mapa dos aparelhos', (r.plans || []).length ? `<p>Verde: atendido no período. Vermelho com “!”: sem atendimento.</p>${(r.plans || []).map((p) => `<figure class="planta"><figcaption>${esc(planSummary(p))}</figcaption>${planSvg(p)}</figure>`).join('')}` : '')}
      ${secao('Pendências e recomendações', r.pendings.length ? htmlTable(['Descrição', 'Prioridade', 'Prazo', 'Situação'], r.pendings.map((p) => [p.description, p.priority, p.deadline ? dia(p.deadline) : '-', p.done ? 'Resolvida' : 'Aberta'])) : '<p>Nenhuma pendência registrada.</p>')}
      ${secao('Registro fotográfico', fotos.length ? `<div class="fotos">${fotos.map((f, i) => `<figure><img src="${png(f.image)}" alt=""/><figcaption>Foto ${i + 1}${f.caption ? `: ${esc(f.caption)}` : ''}</figcaption></figure>`).join('')}</div>` : '')}
      <div class="assinaturas">
        ${assinatura(r.technicianSignature, r.technician || 'Técnico responsável', r.company || 'Prestador')}
        ${assinatura(r.schoolSignature, r.signerName || 'Responsável pelo colégio', 'Colégio Americano Batista')}
      </div>
      <div class="foot"><span>Colégio Americano Batista · Rua Dom Bosco, 1308 · Boa Vista · Recife-PE</span><span>${r.finalizedAt ? `Finalizado em ${esc(dateTimeBR(r.finalizedAt))}` : ''}</span></div>`;
};

export const printService = (r: ServiceReport) => printHtml({
    title: r.number,
    extraCss: '.planta{margin:8px 0;page-break-inside:avoid}.planta figcaption{font-size:9pt;font-weight:700;margin-bottom:3px}.planta svg{border:1px solid #d1d5db;-webkit-print-color-adjust:exact;print-color-adjust:exact}.ident th{width:17%;background:#f3f4f6;color:#374151;border-color:#d1d5db}.ident td{width:33%}.resumo{font-size:10pt;line-height:1.5;white-space:pre-wrap}.fotos{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:8px}.fotos figure{margin:0;page-break-inside:avoid;border:1px solid #d1d5db;padding:4px}.fotos img{width:100%}.fotos figcaption{font-size:8pt}.assinaturas{display:flex;gap:40px;margin-top:44px;page-break-inside:avoid}.assinaturas>div{flex:1;display:flex;flex-direction:column;justify-content:flex-end;text-align:center}.assinaturas img{max-height:70px;max-width:100%;object-fit:contain;margin:0 auto}.assinaturas span{border-top:1px solid #444;padding-top:4px;font-size:9pt}',
    bodyHtml: serviceHtml(r),
});
