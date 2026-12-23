/**
 * Relatórios de serviços (climatização, elevadores, caixa d'água...): regras puras.
 * O roteiro de cada tipo (itens a conferir) fica na tela (frontend/src/lib/serviceTypes.ts);
 * aqui fica o que o servidor precisa garantir.
 */
const TIPOS = {
    climatizacao: 'Climatização', elevador: 'Elevadores', caixa_dagua: "Caixa d'água", extintores: 'Extintores',
    jardinagem: 'Palmeiras e jardinagem', instalacoes: 'Instalações elétricas e hidráulicas', infraestrutura: 'Infraestrutura predial',
    dedetizacao: 'Dedetização', outro: 'Outro serviço',
};
const RESULTADOS = ['Conforme', 'Com ressalva', 'Não conforme', 'Não se aplica'];
const PRIORIDADES = ['Baixa', 'Média', 'Alta', 'Urgente'];
const DIAS_AVISO_SERVICO = 7;
const MAX_FOTOS = 12;

const texto = (v, max) => String(v ?? '').trim().slice(0, max);
const data = (v) => {
    if (!v) return undefined;
    const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T00:00:00.000Z` : v);
    return Number.isNaN(d.getTime()) ? undefined : d;
};
const imagem = (v, max) => (typeof v === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= max ? v : '');
const lista = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);

const num = (v) => Math.max(0, Math.min(10000, Number(v) || 0));
const desvio = (v) => Math.max(-500, Math.min(500, Number(v) || 0));
/** Planta do mapa de climatização: só nomes curtos e posições. */
const planta = (p = {}) => ({
    name: texto(p.name, 60), w: num(p.w) || 1160, h: num(p.h) || 600,
    rooms: lista(p.rooms, 200).map((r) => ({ name: texto(r.name, 80), kind: texto(r.kind, 10), x: num(r.x), y: num(r.y), w: num(r.w), h: num(r.h), dx: desvio(r.dx), dy: desvio(r.dy) })),
    units: lista(p.units, 300).map((u) => ({ tag: texto(u.tag, 20), x: num(u.x), y: num(u.y), done: !!u.done })),
});

/** Aceita só os campos do relatório, já limpos e com tamanho limitado. */
const limpar = (b = {}) => ({
    type: TIPOS[b.type] ? b.type : 'outro',
    title: texto(b.title, 160),
    serviceDate: data(b.serviceDate),
    nextDate: data(b.nextDate),
    place: texto(b.place, 200),
    follower: texto(b.follower, 120),
    company: texto(b.company, 160),
    companyDoc: texto(b.companyDoc, 30),
    technician: texto(b.technician, 120),
    technicianDoc: texto(b.technicianDoc, 60),
    phone: texto(b.phone, 30),
    invoice: texto(b.invoice, 60),
    certificate: texto(b.certificate, 80),
    cost: Math.max(0, Math.round((Number(b.cost) || 0) * 100) / 100),
    summary: texto(b.summary, 4000),
    checklist: lista(b.checklist, 60).map((c) => ({ item: texto(c.item, 200), result: RESULTADOS.includes(c.result) ? c.result : '', note: texto(c.note, 300) })).filter((c) => c.item),
    items: lista(b.items, 300).map((i) => ({
        date: data(i.date), identification: texto(i.identification, 80), location: texto(i.location, 120), description: texto(i.description, 160),
        service: texto(i.service, 600), result: RESULTADOS.includes(i.result) ? i.result : '', note: texto(i.note, 400),
    })).filter((i) => i.identification || i.location || i.description || i.service || i.note),
    pendings: lista(b.pendings, 60).map((p) => ({ description: texto(p.description, 500), priority: PRIORIDADES.includes(p.priority) ? p.priority : 'Média', deadline: data(p.deadline), done: !!p.done })).filter((p) => p.description),
    photos: lista(b.photos, MAX_FOTOS).map((f) => ({ image: imagem(f.image, 600000), caption: texto(f.caption, 160) })).filter((f) => f.image),
    plans: lista(b.plans, 8).map(planta).filter((p) => p.units.length),
    signerName: texto(b.signerName, 120),
    technicianSignature: imagem(b.technicianSignature, 300000),
    schoolSignature: imagem(b.schoolSignature, 300000),
});

/** O que falta para o relatório ser considerado completo (lista vazia = pode finalizar). */
const faltaParaFinalizar = (r) => {
    const falta = [];
    if (!r.serviceDate) falta.push('data do serviço');
    if (!r.company) falta.push('empresa ou prestador');
    if (!r.technician) falta.push('técnico responsável');
    if (!r.summary && !(r.items || []).length) falta.push('resumo do serviço ou itens atendidos');
    if (r.type === 'outro' && !r.title) falta.push('nome do serviço');
    const semResposta = (r.checklist || []).filter((c) => !c.result).length;
    if (semResposta) falta.push(`${semResposta} item(ns) do checklist sem resposta`);
    if ((r.checklist || []).some((c) => c.result === 'Não conforme' && !c.note) ) falta.push('explicar os itens "Não conforme" do checklist');
    return falta;
};

/** Aviso do sino: vale o último relatório finalizado de cada tipo (e título, no "outro"). */
const avisosServico = (finalizados, agora = new Date()) => {
    const ultimo = new Map();
    for (const r of finalizados) {
        const chave = r.type === 'outro' ? `outro:${(r.title || '').toLowerCase()}` : r.type;
        const atual = ultimo.get(chave);
        if (!atual || new Date(r.serviceDate) > new Date(atual.serviceDate)) ultimo.set(chave, r);
    }
    const hoje = Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate());
    return [...ultimo.values()].filter((r) => r.nextDate).map((r) => ({ r, dias: Math.round((new Date(r.nextDate).getTime() - hoje) / 86400000) }))
        .filter((x) => x.dias <= DIAS_AVISO_SERVICO)
        .map(({ r, dias }) => {
            const nome = r.type === 'outro' ? r.title : TIPOS[r.type];
            return {
                id: `servico:${r._id}:${dias}`, tipo: dias < 0 ? 'erro' : 'aviso', titulo: dias < 0 ? 'Serviço atrasado' : 'Serviço a vencer',
                mensagem: `${nome}: o próximo serviço ${dias < 0 ? `está ${-dias} dia(s) atrasado` : dias === 0 ? 'é hoje' : `é em ${dias} dia(s)`}.`,
                quando: r.nextDate, link: 'services',
            };
        });
};

module.exports = { TIPOS, RESULTADOS, PRIORIDADES, MAX_FOTOS, limpar, faltaParaFinalizar, avisosServico };
