'use strict';
/** Consultas comunes sobre la cuenta de crédito de un cliente. */
const M = require('../finance/motor');
const { noEncontrado } = require('../errores');

/** Busca cliente + cuenta respetando el aislamiento multi-tienda. */
async function clienteYCuenta(db, tiendaId, clienteId, { bloquear = false } = {}) {
  const { rows } = await db.query(
    `SELECT c.*, cc.id AS cuenta_id, cc.moneda, cc.limite_credito, cc.max_meses, cc.tipo_tasa, cc.tasa_interes,
            cc.cap_dias, cc.tipo_tasa_mora, cc.tasa_mora, cc.cap_dias_mora, cc.dia_corte,
            to_char(cc.hora_corte, 'HH24:MI') AS hora_corte, cc.dia_pago, cc.estado AS estado_cuenta
       FROM cliente c JOIN cuenta_credito cc ON cc.cliente_id = c.id
      WHERE c.id = $1 AND c.tienda_id = $2 ${bloquear ? 'FOR UPDATE OF cc' : ''}`,
    [clienteId, tiendaId],
  );
  if (!rows[0]) throw noEncontrado('Cliente no encontrado en su tienda');
  return rows[0];
}

/** SumaSaldosCapitalPendientes: capital de las cuotas aún no pagadas (crédito utilizado). */
async function creditoUtilizado(db, cuentaId) {
  const { rows } = await db.query(
    `SELECT COALESCE(SUM(q.amortizacion),0) AS usado
       FROM cronograma_cuotas q JOIN compra c ON c.id = q.compra_id
      WHERE c.cuenta_credito_id = $1 AND q.estado = 'PENDIENTE'`, [cuentaId]);
  return M.r2(rows[0].usado);
}

/** TieneCuotasVencidasImpagas: existe alguna cuota pendiente con vencimiento anterior a la fecha. */
async function tieneCuotasVencidasImpagas(db, cuentaId, fecha) {
  const { rows } = await db.query(
    `SELECT COUNT(*)::int AS n FROM cronograma_cuotas q JOIN compra c ON c.id = q.compra_id
      WHERE c.cuenta_credito_id = $1 AND q.estado = 'PENDIENTE' AND q.fecha_vencimiento < $2`, [cuentaId, fecha]);
  return rows[0].n > 0;
}

/** Resumen de la línea de crédito para pantallas. */
async function resumenLinea(db, cuenta, fecha) {
  const usado = await creditoUtilizado(db, cuenta.cuenta_id);
  const enMora = await tieneCuotasVencidasImpagas(db, cuenta.cuenta_id, fecha);
  const tasas = M.convertirTasas(cuenta.tipo_tasa, cuenta.tasa_interes, M.BASE_ANIO, cuenta.cap_dias);
  const tasasMora = M.convertirTasas(cuenta.tipo_tasa_mora, cuenta.tasa_mora, M.BASE_ANIO, cuenta.cap_dias_mora);
  return {
    limite: M.r2(cuenta.limite_credito).toFixed(2),
    utilizado: usado.toFixed(2),
    disponible: M.r2(M.D(cuenta.limite_credito).minus(usado)).toFixed(2),
    enMora,
    situacion: !cuenta.activo ? 'DE_BAJA' : cuenta.estado_cuenta === 'BLOQUEADA' ? 'BLOQUEADA' : enMora ? 'EN_MORA' : 'AL_DIA',
    tea: tasas.TEA.toFixed(7),
    tem: tasas.TEM.toFixed(7),
    ted: tasas.TED.toFixed(7),
    teaMora: tasasMora.TEA.toFixed(7),
  };
}

module.exports = { clienteYCuenta, creditoUtilizado, tieneCuotasVencidasImpagas, resumenLinea };
