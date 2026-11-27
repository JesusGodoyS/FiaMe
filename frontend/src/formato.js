/** Formatos de presentación (montos a 2 decimales, tasas a 7 decimales, fechas dd/mm/aaaa). */
const SIMBOLO = { PEN: 'S/', USD: 'US$' };
export const dinero = (v, moneda = 'PEN') => `${SIMBOLO[moneda] || 'S/'} ${Number(v || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const num2 = (v) => Number(v || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const tasa7 = (v) => Number(v || 0).toFixed(7);
export const pct = (v, dec = 2) => `${(Number(v || 0) * 100).toLocaleString('es-PE', { minimumFractionDigits: dec, maximumFractionDigits: 7 })} %`;
export const fecha = (v) => {
  if (!v) return '—';
  const [y, m, d] = String(v).slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};
export const fechaHora = (v) => (v ? `${fecha(v)} ${String(v).slice(11, 16)}` : '—');
export const hoyISO = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
export const ahoraISO = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${hoyISO()}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
export const MODALIDAD = { FIN_DE_MES: 'Fin de mes', CUOTAS: 'Cuotas' };
export const SITUACION = {
  AL_DIA: ['Al día', 'b-ok'], EN_MORA: ['En mora', 'b-bad'], BLOQUEADA: ['Bloqueada', 'b-warn'], DE_BAJA: ['De baja', ''],
};
export const UNIDADES = { UND: 'Unidad', KG: 'Kilogramo', LT: 'Litro', PAQ: 'Paquete', CAJA: 'Caja', SERVICIO: 'Servicio' };
export const tipoTasaTexto = (tipo, valor, cap) => (tipo === 'NOMINAL'
  ? `TNA ${pct(valor)} cap. ${cap === 1 ? 'diaria' : cap === 30 ? 'mensual' : `cada ${cap} días`}`
  : `TEA ${pct(valor)}`);
export const diasHasta = (f) => {
  const [y, m, d] = String(f).slice(0, 10).split('-').map(Number);
  const [y2, m2, d2] = hoyISO().split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y2, m2 - 1, d2)) / 86400000);
};
