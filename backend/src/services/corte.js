'use strict';
/**
 * Algoritmo 7.5 GenerarEstadoCuentaCorte y 7.6 EjecutarCorteDiario.
 * En la fecha de corte consolida, por cliente, las compras y cuotas que vencen en
 * la siguiente fecha de pago (ordenadas por fecha de compra), con los intereses
 * por los días transcurridos, y agrega la deuda vencida de ciclos anteriores con
 * su ítem de "Intereses por mora".
 */
const { tx, query } = require('../db');
const M = require('../finance/motor');
const F = require('../finance/fechas');
const { rechazo, conflicto } = require('../errores');
const { clienteYCuenta } = require('./cuentas');
const { registrar } = require('../auditoria');

async function generarEstadoCuentaCorte(db, usuario, clienteId, fechaCorte) {
  // --- 1. Verificación de la cuenta ---
  const cuenta = await clienteYCuenta(db, usuario.tiendaId, clienteId, { bloquear: true });
  const { y, m } = F.partes(fechaCorte);
  const corte = F.fechaDelDia(y, m, cuenta.dia_corte);
  if (corte !== fechaCorte) throw rechazo(`El día de corte de este cliente es el ${cuenta.dia_corte}`);
  const existe = await db.query('SELECT id FROM estado_cuenta WHERE cuenta_credito_id = $1 AND fecha_corte = $2', [cuenta.cuenta_id, corte]);
  if (existe.rows[0]) throw conflicto('Ya se generó el estado de cuenta de este corte');
  // --- 2. Fecha de pago del ciclo ---
  let fechaPagoEsperada = F.fechaDelDia(y, m, cuenta.dia_pago);
  if (fechaPagoEsperada <= corte) fechaPagoEsperada = F.sumarMeses(fechaPagoEsperada, 1, cuenta.dia_pago);
  const limiteCorte = `${corte} ${cuenta.hora_corte}`;
  // --- 3. Cuotas del ciclo (cada compra conserva su tasa congelada; tolera cambios posteriores de dia_pago) ---
  const ciclo = await db.query(
    `SELECT q.*, c.fecha_hora, c.modalidad, c.monto_financiado, c.n_cuotas, c.tea_aplicada, c.tea_mora_aplicada
       FROM cronograma_cuotas q JOIN compra c ON c.id = q.compra_id
      WHERE c.cuenta_credito_id = $1 AND q.estado = 'PENDIENTE' AND q.estado_cuenta_id IS NULL
        AND c.fecha_hora <= $2::timestamp AND q.fecha_vencimiento >= $4 AND q.fecha_vencimiento <= $3
      ORDER BY c.fecha_hora, q.numero_cuota`, [cuenta.cuenta_id, limiteCorte, fechaPagoEsperada, corte]);
  // --- 4. Deuda vencida de ciclos anteriores (genera intereses por mora) ---
  const vencidas = await db.query(
    `SELECT q.*, c.fecha_hora, c.modalidad, c.tea_mora_aplicada
       FROM cronograma_cuotas q JOIN compra c ON c.id = q.compra_id
      WHERE c.cuenta_credito_id = $1 AND q.estado = 'PENDIENTE' AND q.fecha_vencimiento < $2
      ORDER BY q.fecha_vencimiento, c.fecha_hora`, [cuenta.cuenta_id, corte]);
  if (ciclo.rows.length === 0 && vencidas.rows.length === 0) return null;

  // --- 5. Interés de compras a fin de mes recalculado con la TEA congelada de la compra ---
  const cuotasCiclo = ciclo.rows.map((q) => {
    let { interes, dias_interes: diasInteres } = q;
    if (q.modalidad === 'FIN_DE_MES') {
      diasInteres = F.diasEntre(F.soloFecha(q.fecha_hora), fechaPagoEsperada);
      interes = M.interesPorDias(q.monto_financiado, q.tea_aplicada, diasInteres).toFixed(2);
    }
    return {
      cuotaId: q.id, compraId: q.compra_id, fechaCompra: q.fecha_hora, modalidad: q.modalidad, numeroCuota: q.numero_cuota,
      nCuotas: q.n_cuotas, fechaVencimiento: q.fecha_vencimiento, diasInteres, interes, amortizacion: q.amortizacion,
    };
  });
  const cuotasVencidas = vencidas.rows.map((q) => ({
    cuotaId: q.id, compraId: q.compra_id, fechaCompra: q.fecha_hora, modalidad: q.modalidad, numeroCuota: q.numero_cuota,
    fechaVencimiento: q.fecha_vencimiento, interes: q.interes, amortizacion: q.amortizacion, teaMora: q.tea_mora_aplicada,
  }));
  const L = M.calcularListadoPago(cuotasCiclo, cuotasVencidas, fechaPagoEsperada);

  // --- 6. Persistencia ---
  const ins = await db.query(
    `INSERT INTO estado_cuenta (cuenta_credito_id, fecha_corte, fecha_pago_esperada, total_capital, total_interes,
       total_vencido, total_mora, total_exigible, estado)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'PENDIENTE') RETURNING id`,
    [cuenta.cuenta_id, corte, fechaPagoEsperada, L.totalCapital.toFixed(2), L.totalInteres.toFixed(2),
      L.totalVencido.toFixed(2), L.totalMora.toFixed(2), L.totalExigible.toFixed(2)]);
  const ecId = ins.rows[0].id;
  for (const c of cuotasCiclo) {
    await db.query(
      `UPDATE cronograma_cuotas SET estado_cuenta_id = $1, interes = $2, dias_interes = $3,
         cuota_mensual = amortizacion + $2::numeric WHERE id = $4`, [ecId, c.interes, c.diasInteres, c.cuotaId]);
  }
  await registrar(db, usuario, 'GENERAR_CORTE', 'estado_cuenta', ecId, { clienteId, fechaCorte: corte, total: L.totalExigible.toFixed(2) });
  return { estadoCuentaId: ecId, clienteId, moneda: cuenta.moneda, fechaCorte: corte, fechaPagoEsperada, totalExigible: L.totalExigible.toFixed(2) };
}

/** 7.6 EjecutarCorteDiario: genera el listado de pago de cada cliente cuyo día de corte es la fecha indicada. */
async function ejecutarCorte(usuario, fechaCorte, clienteId = null) {
  const { y, m, d } = F.partes(fechaCorte);
  const { rows } = await query(
    `SELECT c.id FROM cliente c JOIN cuenta_credito cc ON cc.cliente_id = c.id
      WHERE c.tienda_id = $1 AND c.activo AND ($2::int IS NULL OR c.id = $2)
        AND cc.dia_corte = $3 ORDER BY c.apellidos, c.nombres`,
    [usuario.tiendaId, clienteId, d]);
  if (clienteId && rows.length === 0) throw rechazo('El cliente no tiene corte en esa fecha');
  const generados = [];
  const omitidos = [];
  for (const r of rows) {
    try {
      const ec = await tx((db) => generarEstadoCuentaCorte(db, usuario, r.id, F.fechaDelDia(y, m, d)));
      if (ec) generados.push(ec); else omitidos.push({ clienteId: r.id, motivo: 'Sin consumos en el ciclo' });
    } catch (e) {
      omitidos.push({ clienteId: r.id, motivo: e.message });
    }
  }
  return { fechaCorte, generados, omitidos };
}

/** Detalle de un estado de cuenta (listado de pago) para pantalla. */
async function detalleEstadoCuenta(db, tiendaId, ecId) {
  const { rows } = await db.query(
    `SELECT ec.*, cl.id AS cliente_id, cl.nombres, cl.apellidos, cl.dni, cc.moneda, cc.limite_credito
       FROM estado_cuenta ec JOIN cuenta_credito cc ON cc.id = ec.cuenta_credito_id
       JOIN cliente cl ON cl.id = cc.cliente_id
      WHERE ec.id = $1 AND cl.tienda_id = $2`, [ecId, tiendaId]);
  const ec = rows[0];
  if (!ec) return null;
  const items = await db.query(
    `SELECT q.id, q.numero_cuota, q.fecha_vencimiento, q.dias_interes, q.interes, q.amortizacion, q.cuota_mensual, q.estado,
            c.id AS compra_id, c.fecha_hora, c.modalidad, c.n_cuotas, c.tasa_interes, c.tipo_tasa, c.tea_aplicada,
            (SELECT string_agg(p.descripcion, ', ' ORDER BY dc.id) FROM detalle_compra dc JOIN producto p ON p.id = dc.producto_id WHERE dc.compra_id = c.id) AS productos
       FROM cronograma_cuotas q JOIN compra c ON c.id = q.compra_id
      WHERE q.estado_cuenta_id = $1 ORDER BY c.fecha_hora, q.numero_cuota`, [ecId]);
  const venc = await db.query(
    `SELECT q.id, q.numero_cuota, q.fecha_vencimiento, q.interes, q.amortizacion, c.fecha_hora, c.modalidad, c.tea_mora_aplicada
       FROM cronograma_cuotas q JOIN compra c ON c.id = q.compra_id
      WHERE c.cuenta_credito_id = $1 AND q.fecha_vencimiento < $2 AND (q.estado = 'PENDIENTE' OR q.id IN (
            SELECT pd.cuota_id FROM pago_detalle pd JOIN pago p ON p.id = pd.pago_id WHERE p.fecha_pago_real > $2))
      ORDER BY q.fecha_vencimiento`, [ec.cuenta_credito_id, ec.fecha_corte]);
  const vencidos = venc.rows.map((q) => {
    const pend = M.r2(M.D(q.interes).plus(q.amortizacion));
    const dias = Math.max(0, F.diasEntre(q.fecha_vencimiento, ec.fecha_pago_esperada));
    return { ...q, pendiente: pend.toFixed(2), diasMora: dias, mora: M.interesPorDias(pend, q.tea_mora_aplicada, dias).toFixed(2) };
  });
  return { ...ec, items: items.rows, vencidos };
}

module.exports = { generarEstadoCuentaCorte, ejecutarCorte, detalleEstadoCuenta };
