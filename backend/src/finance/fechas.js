'use strict';
/**
 * Utilidades de fechas sin zona horaria (las fechas se manejan como texto
 * 'YYYY-MM-DD' y las fechas-hora como 'YYYY-MM-DDTHH:mm'), para que los
 * días transcurridos no cambien por el huso horario del servidor.
 */

function partes(fecha) {
  const [y, m, d] = String(fecha).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) throw new Error(`Fecha inválida: ${fecha}`);
  return { y, m, d };
}

function aTexto(y, m, d) {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toISOString().slice(0, 10);
}

function ultimoDiaDelMes(y, m) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** FechaDelDia: si el mes no tiene ese día, usa el último día del mes. */
function fechaDelDia(y, m, dia) {
  const base = new Date(Date.UTC(y, m - 1, 1));
  const yy = base.getUTCFullYear();
  const mm = base.getUTCMonth() + 1;
  return aTexto(yy, mm, Math.min(dia, ultimoDiaDelMes(yy, mm)));
}

/** SumarMeses: mismo día fijo k meses después. */
function sumarMeses(fecha, k, diaFijo) {
  const { y, m } = partes(fecha);
  return fechaDelDia(y, m + k, diaFijo);
}

/** DiasEntre(F1, F2) = días calendario de F1 a F2 (F2 - F1). */
function diasEntre(f1, f2) {
  const a = partes(f1);
  const b = partes(f2);
  return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86400000);
}

function soloFecha(fechaHora) {
  return String(fechaHora).slice(0, 10);
}

/** Normaliza 'YYYY-MM-DD HH:mm[:ss]' o Date a 'YYYY-MM-DDTHH:mm'. */
function normalizarFechaHora(v) {
  if (v instanceof Date) {
    const p = (n) => String(n).padStart(2, '0');
    return `${v.getFullYear()}-${p(v.getMonth() + 1)}-${p(v.getDate())}T${p(v.getHours())}:${p(v.getMinutes())}`;
  }
  const s = String(v).replace(' ', 'T');
  return s.length >= 16 ? s.slice(0, 16) : `${s.slice(0, 10)}T00:00`;
}

function hoy() {
  return normalizarFechaHora(new Date()).slice(0, 10);
}

function formatoPeru(fecha) {
  const { y, m, d } = partes(fecha);
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

module.exports = { partes, fechaDelDia, sumarMeses, diasEntre, soloFecha, normalizarFechaHora, hoy, formatoPeru };
