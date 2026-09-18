/**
 * Converte documentos "lean" (objetos puros vindos do MongoDB) para o formato
 * esperado pelo frontend: `_id` -> `id` (string), remove `__v` e `password`.
 * Funciona recursivamente em objetos populados e arrays.
 */
const { Types } = require('mongoose');

const isPlainObject = (v) => v !== null && typeof v === 'object' && !(v instanceof Date) && !(v instanceof Types.ObjectId) && !Buffer.isBuffer(v);

function toClient(value) {
    if (Array.isArray(value)) return value.map(toClient);
    if (value instanceof Types.ObjectId) return value.toString();
    if (!isPlainObject(value)) return value;

    const out = {};
    for (const [key, val] of Object.entries(value)) {
        if (key === '__v' || key === 'password') continue;
        if (key === '_id') {
            out.id = val ? val.toString() : val;
            continue;
        }
        out[key] = toClient(val);
    }
    return out;
}

module.exports = toClient;
