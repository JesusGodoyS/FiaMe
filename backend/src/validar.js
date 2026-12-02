'use strict';
/** Validaciones de los datos de entrada (Sección 6.a del informe). */
const Decimal = require('decimal.js');
const { rechazo } = require('./errores');

const texto = (v, campo, nombre, { min = 1, max = 255, requerido = true } = {}) => {
  const s = (v ?? '').toString().trim();
  if (!s) { if (requerido) throw rechazo(`${nombre} es obligatorio`, campo); return null; }
  if (s.length < min || s.length > max) throw rechazo(`${nombre} debe tener entre ${min} y ${max} caracteres`, campo);
  return s;
};
const patron = (v, campo, nombre, re, msg, requerido = true) => {
  const s = texto(v, campo, nombre, { requerido });
  if (s !== null && !re.test(s)) throw rechazo(msg, campo);
  return s;
};
const entero = (v, campo, nombre, min, max) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw rechazo(`${nombre} debe ser un entero entre ${min} y ${max}`, campo);
  return n;
};
const monto = (v, campo, nombre, { min = 0, estricto = false } = {}) => {
  const s = String(v ?? '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(s)) throw rechazo(`${nombre} debe ser un monto con hasta 2 decimales`, campo);
  const n = new Decimal(s);
  if (estricto ? n.lte(min) : n.lt(min)) throw rechazo(`${nombre} debe ser ${estricto ? 'mayor que' : 'mayor o igual a'} ${min}`, campo);
  return s;
};
/** Tasa ingresada en porcentaje (ej. 36) -> fracción exacta con 7 decimales (0.3600000). */
const tasaPorcentaje = (v, campo, nombre) => {
  const s = String(v ?? '').trim();
  if (!/^\d+(\.\d{1,5})?$/.test(s)) throw rechazo(`${nombre} debe ser un porcentaje positivo (hasta 5 decimales porcentuales = 7 decimales en fracción)`, campo);
  const frac = new Decimal(s).div(100).toDecimalPlaces(7, Decimal.ROUND_HALF_UP);
  if (frac.lte(0) || frac.gt(10)) throw rechazo(`${nombre} debe ser mayor que 0 % y menor o igual a 1000 %`, campo);
  return frac.toFixed(7);
};
/** Valida que la TEA equivalente no supere el tope máximo BCRP parametrizado (Art. 1243 C.C.). */
const validarTopeBcrp = (tea, campo, nombre, topeTea) => {
  const teaD = new Decimal(tea);
  const topeD = new Decimal(topeTea);
  if (teaD.gt(topeD)) {
    const teaPct = teaD.times(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
    const topePct = topeD.times(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
    throw rechazo(`${nombre} equivalente (TEA ${teaPct} %) supera el tope máximo BCRP configurado (${topePct} % TEA)`, campo);
  }
  return teaD;
};
const fecha = (v, campo, nombre) => patron(v, campo, nombre, /^\d{4}-\d{2}-\d{2}$/, `${nombre} debe tener formato AAAA-MM-DD`);
const fechaHora = (v, campo, nombre) => patron(v, campo, nombre, /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/, `${nombre} debe tener formato AAAA-MM-DD HH:mm`);
const uno = (v, campo, nombre, opciones) => {
  if (!opciones.includes(v)) throw rechazo(`${nombre} debe ser uno de: ${opciones.join(', ')}`, campo);
  return v;
};
const password = (v, campo = 'password') => {
  const s = String(v ?? '');
  if (s.length < 8 || s.length > 64) throw rechazo('La contraseña debe tener entre 8 y 64 caracteres', campo);
  return s;
};
const usuario = (v, campo = 'username') => patron(v, campo, 'El usuario', /^[a-zA-Z0-9._@-]{4,40}$/, 'El usuario debe tener de 4 a 40 caracteres (letras, números, . _ @ -)');

module.exports = { texto, patron, entero, monto, tasaPorcentaje, validarTopeBcrp, fecha, fechaHora, uno, password, usuario };
