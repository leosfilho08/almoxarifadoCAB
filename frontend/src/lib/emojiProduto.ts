/**
 * Emoji provisório do produto (enquanto não há foto real), escolhido pelo nome e, na falta, pela categoria.
 * Regras em ordem: a primeira que casar vence, então as mais específicas vêm antes.
 */
const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const REGRAS: Array<[RegExp, string]> = [
    // específicas primeiro (compostas que contêm palavras de regras mais gerais)
    [/\b(papel higienico|papel toalha|toalha de papel|guardanapo|lenco)\b/, '🧻'],
    [/\b(sabonete liquido|sabao liquido)\b/, '🧼'],
    [/\b(tinta de impressora|toner|cartucho)\b/, '🖨️'],
    [/\b(tinta parede|tinta de parede|massa corrida|rolo de pintura|trincha|lixa)\b/, '🎨'],
    [/\b(fita isolante|fita metrica)\b/, '🔧'],
    [/\b(pincel atomico|marcador de quadro)\b/, '🖍️'],
    [/\b(lapis de cor|giz de cera)\b/, '🖍️'],
    // escrita e desenho
    [/\b(caneta|esferografica|marca[- ]?texto|marcador de texto)\b/, '🖊️'],
    [/\b(lapis|lapiseira|grafite)\b/, '✏️'],
    [/\b(pincel atomico|pincel|quadro branco|marcador)\b/, '🖍️'],
    [/\b(giz|giz de cera|lapis de cor)\b/, '🖍️'],
    [/\b(borracha|corretivo|apontador)\b/, '🧽'],
    [/\b(tinta|guache|aquarela)\b/, '🎨'],
    [/\b(tesoura)\b/, '✂️'],
    [/\b(cola|fita adesiva|durex|fita crepe|fita)\b/, '📎'],
    [/\b(grampo|grampeador|clips|clipe|prendedor|elastico)\b/, '📎'],
    [/\b(regua|esquadro|transferidor|compasso)\b/, '📏'],
    [/\b(calculadora)\b/, '🧮'],
    // papel e escritório
    [/\b(papel|sulfite|a4|a3|cartolina|folha|eva|cartao|etiqueta|post[- ]?it)\b/, '📄'],
    [/\b(caderno|agenda|bloco|livro|apostila)\b/, '📓'],
    [/\b(pasta|arquivo|envelope|classificador|fichario)\b/, '🗂️'],
    [/\b(impressora)\b/, '🖨️'],
    [/\b(pilha|bateria)\b/, '🔋'],
    [/\b(lampada|luminaria)\b/, '💡'],
    [/\b(cabo|carregador|fonte|adaptador|extensao|tomada|filtro de linha)\b/, '🔌'],
    [/\b(mouse|teclado|pendrive|hd|ssd|monitor|webcam|fone|headset)\b/, '🖱️'],
    // limpeza e higiene
    [/\b(sabonete|sabao|detergente|desinfetante|alvejante|agua sanitaria|cloro|limpa|multiuso|amaciante|lava)\b/, '🧴'],
    [/\b(alcool|alcool em gel|gel)\b/, '🧴'],
    [/\b(esponja|bucha|pano|flanela|rodo|vassoura|escova|balde|pa de lixo|luva)\b/, '🧽'],
    [/\b(saco de lixo|saco para lixo|lixeira|sacola)\b/, '🗑️'],
    [/\b(mascara)\b/, '😷'],
    [/\b(fralda|absorvente)\b/, '🧷'],
    // copa e cozinha
    [/\b(cafe|capuccino|cappuccino)\b/, '☕'],
    [/\b(acucar|adocante|sal)\b/, '🧂'],
    [/\b(leite|achocolatado|iogurte|queijo|manteiga)\b/, '🥛'],
    [/\b(agua mineral|agua|galao)\b/, '💧'],
    [/\b(suco|refrigerante|bebida)\b/, '🧃'],
    [/\b(biscoito|bolacha|bolo|pao|torrada|cereal)\b/, '🍪'],
    [/\b(arroz|feijao|macarrao|farinha|massa)\b/, '🍚'],
    [/\b(fruta|banana|maca|laranja|limao)\b/, '🍎'],
    [/\b(copo|xicara|caneca|prato|talher|garfo|colher|faca|marmita|descartavel)\b/, '🥤'],
    [/\b(garrafa|squeeze|jarra)\b/, '🍶'],
    // esportes, manutenção, jardim, saúde
    [/\b(bola|futsal|volei|basquete|jogo|colchonete|corda|cone)\b/, '⚽'],
    [/\b(apito|cronometro|medalha|troféu|trofeu)\b/, '🏅'],
    [/\b(martelo|chave|alicate|parafuso|prego|furadeira|fita isolante|serra|trena)\b/, '🔧'],
    [/\b(cadeado|fechadura|chaveiro)\b/, '🔒'],
    [/\b(planta|adubo|terra|vaso|mangueira|semente)\b/, '🌱'],
    [/\b(curativo|band[- ]?aid|gaze|esparadrapo|termometro|remedio|medicamento|pomada|soro)\b/, '🩹'],
    [/\b(camiseta|uniforme|jaleco|bone|meia|avental|touca)\b/, '👕'],
    [/\b(brinquedo|massinha|lego|quebra[- ]?cabeca|boneca)\b/, '🧸'],
    [/\b(bandeira|faixa|banner|cartaz|balao|bexiga|enfeite)\b/, '🎈'],
];

/** Dicas pela categoria, quando o nome não ajuda. */
const POR_CATEGORIA: Array<[RegExp, string]> = [
    [/limpeza|higiene/, '🧴'], [/papelaria|escritorio|material de escrit/, '🖊️'], [/papel/, '📄'],
    [/copa|cozinha|alimento|mercearia|bebida/, '🍽️'], [/inform|eletron|tecnolog/, '🖱️'], [/eletric|iluminacao/, '💡'],
    [/manutencao|ferramenta|construcao/, '🔧'], [/esporte|educacao fisica/, '⚽'], [/saude|enfermaria|farmacia/, '🩹'],
    [/jardin|limpeza externa/, '🌱'], [/descart/, '🥤'], [/festa|evento|decoracao/, '🎈'], [/uniforme|vestuario/, '👕'],
    [/pedagog|infantil|arte/, '🎨'],
];

/** Devolve o emoji do produto, ou '' quando nada combina (a tela mostra as iniciais). */
export const emojiDoProduto = (nome: string, categoria = ''): string => {
    const n = semAcento(nome || '');
    for (const [re, e] of REGRAS) if (re.test(n)) return e;
    const c = semAcento(categoria || '');
    for (const [re, e] of POR_CATEGORIA) if (re.test(c)) return e;
    return '';
};
