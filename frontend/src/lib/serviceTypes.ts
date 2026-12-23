/**
 * Padrão de cada relatório de serviço: o que sempre precisa ser conferido.
 * A periodicidade é só uma sugestão para a próxima data (pode ser mudada em cada relatório;
 * confirme com cada prestador/contrato).
 */
export interface ServiceType {
    key: string; label: string; periodicityDays: number;
    /** Como se chama cada linha atendida: aparelho, elevador, extintor... */
    itemLabel: string; idPlaceholder: string;
    checklist: string[];
}

export const SERVICE_TYPES: ServiceType[] = [
    { key: 'climatizacao', label: 'Climatização', periodicityDays: 30, itemLabel: 'Aparelho', idPlaceholder: 'AC-01', checklist: [
        'Filtros de ar limpos', 'Serpentina da evaporadora higienizada', 'Bandeja e dreno desobstruídos', 'Serpentina da condensadora limpa',
        'Pressão e carga de gás verificadas', 'Conexões elétricas e capacitores verificados', 'Teste de funcionamento e temperaturas'] },
    { key: 'elevador', label: 'Elevadores', periodicityDays: 30, itemLabel: 'Elevador', idPlaceholder: 'ELV-01', checklist: [
        'Portas e sensores de abertura', 'Nivelamento nos pavimentos', 'Freio e máquina de tração', 'Cabos, polias e guias',
        'Quadro de comando e fiação', 'Botoeiras, iluminação e ventilação da cabine', 'Alarme e comunicação de emergência', 'Casa de máquinas e poço limpos e secos'] },
    { key: 'caixa_dagua', label: "Caixa d'água", periodicityDays: 180, itemLabel: 'Reservatório', idPlaceholder: 'CX-01', checklist: [
        'Esvaziamento e limpeza das paredes e fundo', 'Desinfecção realizada', 'Tampas vedadas e sem rachaduras', 'Sem vazamentos ou infiltrações',
        'Boias e registros funcionando', 'Extravasor e ventilação protegidos com tela', 'Laudo de potabilidade / certificado entregue'] },
    { key: 'extintores', label: 'Extintores', periodicityDays: 30, itemLabel: 'Extintor', idPlaceholder: 'EXT-01', checklist: [
        'Todos no local e sinalizados', 'Acesso desobstruído', 'Lacres e pinos intactos', 'Manômetros na faixa verde',
        'Mangueiras e bicos sem danos', 'Carga e teste dentro da validade', 'Selo de inspeção presente'] },
    { key: 'jardinagem', label: 'Palmeiras e jardinagem', periodicityDays: 30, itemLabel: 'Planta / área', idPlaceholder: 'Palmeira 01', checklist: [
        'Folhas e cachos secos retirados', 'Sem risco de queda sobre pessoas, telhados ou fiação', 'Sinais de pragas ou doenças verificados', 'Poda e capinação das áreas', 'Adubação / tratamento aplicado', 'Resíduos recolhidos e área isolada durante o serviço'] },
    { key: 'instalacoes', label: 'Instalações elétricas e hidráulicas', periodicityDays: 90, itemLabel: 'Ponto', idPlaceholder: 'QD-01', checklist: [
        'Quadros elétricos fechados e identificados', 'Disjuntores, DR e aterramento verificados', 'Sem fios expostos ou aquecimento', 'Tomadas e iluminação funcionando',
        'Torneiras, descargas e sifões sem vazamento', 'Ralos e esgoto desobstruídos', 'Bombas funcionando'] },
    { key: 'infraestrutura', label: 'Infraestrutura predial', periodicityDays: 90, itemLabel: 'Item', idPlaceholder: 'Telhado bloco A', checklist: [
        'Telhado, calhas e rufos', 'Paredes, pintura e infiltrações', 'Pisos, escadas e corrimãos', 'Portas, janelas, grades e fechaduras',
        'Forros e luminárias fixados', 'Sinalização e rotas de fuga livres'] },
    { key: 'dedetizacao', label: 'Dedetização', periodicityDays: 90, itemLabel: 'Área', idPlaceholder: 'Cantina', checklist: [
        'Áreas tratadas sem pessoas e alimentos protegidos', 'Produtos e ficha de segurança informados', 'Iscas e armadilhas identificadas', 'Prazo para retorno ao local informado', 'Certificado de execução entregue'] },
    { key: 'outro', label: 'Outro serviço', periodicityDays: 30, itemLabel: 'Item', idPlaceholder: '01', checklist: [
        'Serviço executado conforme combinado', 'Local entregue limpo', 'Funcionamento testado'] },
];

export const serviceType = (key: string) => SERVICE_TYPES.find((t) => t.key === key) || SERVICE_TYPES[SERVICE_TYPES.length - 1];
export const RESULTS = ['Conforme', 'Com ressalva', 'Não conforme', 'Não se aplica'];
export const PRIORITIES = ['Baixa', 'Média', 'Alta', 'Urgente'];
export const MAX_PHOTOS = 12;

export const addDays = (iso: string, days: number) => {
    if (!iso) return '';
    const d = new Date(`${iso}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
};

export type ServiceStatus = { tone: 'success' | 'warning' | 'danger' | 'secondary'; label: string };
/** Situação de um serviço pela data prevista do próximo (AAAA-MM-DD). */
export const serviceStatus = (nextDate: string | undefined, today: string): ServiceStatus => {
    if (!nextDate) return { tone: 'secondary', label: 'Sem previsão' };
    const dias = Math.round((Date.parse(nextDate.slice(0, 10)) - Date.parse(today)) / 86400000);
    if (dias < 0) return { tone: 'danger', label: `Atrasado há ${-dias} dia(s)` };
    if (dias <= 7) return { tone: 'warning', label: dias === 0 ? 'Vence hoje' : `Vence em ${dias} dia(s)` };
    return { tone: 'success', label: 'Em dia' };
};
