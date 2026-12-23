/** Números sequenciais por ano (TR-2026-0001, EMP-2026-0001), com nova tentativa se dois gravarem juntos. */
const criarNumerado = async (Model, prefixo, dados) => {
    const ano = new Date().getFullYear();
    for (let tentativa = 0; tentativa < 5; tentativa++) {
        const ultimo = await Model.findOne({ number: new RegExp(`^${prefixo}-${ano}-`) }).sort({ number: -1 }).select('number').lean();
        const n = ultimo ? Number(ultimo.number.split('-')[2]) + 1 : 1;
        try {
            return await Model.create({ ...dados, number: `${prefixo}-${ano}-${String(n + tentativa).padStart(4, '0')}` });
        } catch (e) {
            // só repete quando o conflito é no NÚMERO; outro índice único (ex.: bem já emprestado) sobe para quem chamou
            if (e.code !== 11000 || (e.keyPattern && !e.keyPattern.number)) throw e;
        }
    }
    throw Object.assign(new Error('Não foi possível gerar o número. Tente novamente.'), { statusCode: 409 });
};

module.exports = { criarNumerado };
