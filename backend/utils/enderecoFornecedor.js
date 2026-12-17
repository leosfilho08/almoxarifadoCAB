/**
 * Endereço do fornecedor a partir do bloco <enderEmit> da NF-e/NFC-e
 * (xLgr, nro, xCpl, xBairro, xMun, UF, CEP). Fica em uma linha só, no formato que o Google Maps e o Waze entendem.
 */
const texto = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();

const cepFormatado = (cep) => {
    const d = texto(cep).replace(/\D/g, '');
    return d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : '';
};

/** "Rua X, 123, Sala 2, Boa Vista, Recife - PE, 50070-070". Sem logradouro, devolve vazio (cidade sozinha não serve de rota). */
const enderecoDaNfe = (ender) => {
    if (!ender || !texto(ender.xLgr)) return '';
    const rua = [texto(ender.xLgr), texto(ender.nro) && texto(ender.nro).toUpperCase() !== 'S/N' ? texto(ender.nro) : (texto(ender.nro) ? 'S/N' : '')]
        .filter(Boolean).join(', ');
    const cidade = [texto(ender.xMun), texto(ender.UF)].filter(Boolean).join(' - ');
    return [rua, texto(ender.xCpl), texto(ender.xBairro), cidade, cepFormatado(ender.CEP)].filter(Boolean).join(', ');
};

module.exports = { enderecoDaNfe, cepFormatado };
