// Envolve handlers assíncronos repassando erros ao middleware global.
module.exports = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
