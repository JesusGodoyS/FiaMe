'use strict';
/**
 * Algoritmo 7.4 ProcesarCobroConPrelacion.
 * Calcula la mora por cada partida exigible con la tasa moratoria CONGELADA en su
 * compra, exige el pago exacto (sin pagos parciales) e imputa el pago en el
 * orden: 1.º interés moratorio, 2.º interés compensatorio, 3.º capital.
 */
const { tx } = require('../db');
const M = require('../finance/motor');
const { rechazo } = require('../errores');
const { clienteYCuenta } = require('./cuentas');
const { registrar } = require('../auditoria');

/** Partidas exigibles: cuotas pendientes ya facturadas en un corte o ya vencidas a la fecha. */
async function partidasExigibles(db, cuentaId, fechaPago) {
  const { rows } = await db.query(
    `SELECT q.id AS cuota_id, q.compra_id, q.estado_cuenta_id, q.numero_cuota, q.fecha_vencimiento, q.interes, q.amortizacion,
            c.fecha_hora, c.modalidad, c.n_cuotas, c.tea_mora_aplicada
       FROM cronograma_cuotas q JOIN compra c ON c.id = q.compra_id
      WHERE c.cuenta_credito_id = $1 AND q.estado = 'PENDIENTE'
        AND (q.estado_cuenta_id IS NOT NULL OR q.fecha_vencimiento <= $2)
      ORDER BY q.fecha_vencimiento, c.fecha_hora, q.numero_cuota`, [cuentaId, fechaPago]);
  return rows.map((r) => ({
    cuotaId: r.cuota_id, compraId: r.compra_id, estadoCuentaId: r.estado_cuenta_id, numeroCuota: r.numero_cuota,
    nCuotas: r.n_cuotas, fechaVencimiento: r.fecha_vencimiento, fechaCompra: r.fecha_hora, modalidad: r.modalidad,
    interes: r.interes, amortizacion: r.amortizacion, teaMora: r.tea_mora_aplicada, // tasa moratoria congelada en la compra
  }));
}

function serializarCobro(cobro) {
  return {
    diasMora: cobro.diasMora,
    totalMora: cobro.totalMora.toFixed(2),
    totalInteres: cobro.totalInteres.toFixed(2),
    totalCapital: cobro.totalCapital.toFixed(2),
    totalAPagar: cobro.totalAPagar.toFixed(2),
    detalle: cobro.detalle.map((p) => ({
      cuotaId: p.cuotaId, compraId: p.compraId, numeroCuota: p.numeroCuota, nCuotas: p.nCuotas, modalidad: p.modalidad,
      fechaCompra: p.fechaCompra, fechaVencimiento: p.fechaVencimiento, diasMora: p.diasMora, teaMora: p.teaMora,
      mora: p.mora.toFixed(2), interes: p.interes.toFixed(2), capital: p.amortizacion.toFixed(2),
      total: M.r2(p.mora.plus(p.pendiente)).toFixed(2),
    })),
  };
}

async function previsualizarCobro(db, usuario, clienteId, fechaPago) {
  const cuenta = await clienteYCuenta(db, usuario.tiendaId, clienteId);
  const partidas = await partidasExigibles(db, cuenta.cuenta_id, fechaPago);
  if (partidas.length === 0) throw rechazo('No hay deuda exigible a esta fecha');
  return { cliente: { id: cuenta.id, nombres: cuenta.nombres, apellidos: cuenta.apellidos, dni: cuenta.dni, moneda: cuenta.moneda }, moneda: cuenta.moneda, fechaPago, ...serializarCobro(M.calcularCobro(partidas, fechaPago)) };
}

async function procesarCobro(usuario, { clienteId, fechaPago, montoRecibido, medioPago, numeroOperacion }) {
  if (!fechaPago) throw rechazo('Indique la fecha de pago', 'fechaPago');
  return tx(async (db) => {
    const cuenta = await clienteYCuenta(db, usuario.tiendaId, clienteId, { bloquear: true });
    // --- 1. Partidas exigibles ---
    const partidas = await partidasExigibles(db, cuenta.cuenta_id, fechaPago);
    if (partidas.length === 0) throw rechazo('No hay deuda exigible a esta fecha');
    // --- 2 y 3. Mora por partida y total a pagar ---
    const cobro = M.calcularCobro(partidas, fechaPago);
    // --- 4. Sin pagos parciales ni excedentes ---
    const err = M.validarMontoPago(montoRecibido, cobro.totalAPagar);
    if (err) throw rechazo(err, 'montoRecibido');
    // --- 5. Imputación por prelación ---
    const imp = M.imputarPrelacion(cobro.detalle, cobro.totalAPagar);
    const tot = (k) => M.r2(imp.detalle.reduce((s, p) => s.plus(p[k]), M.D(0))).toFixed(2);
    // --- 6. Persistencia atómica ---
    const { rows } = await db.query(
      `INSERT INTO pago (cuenta_credito_id, registrado_por, fecha_pago_real, dias_mora, mora_pagada, interes_pagado,
         capital_pagado, monto_total_pagado, medio_pago, numero_operacion)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [cuenta.cuenta_id, usuario.id, fechaPago, cobro.diasMora, tot('pagMora'), tot('pagInteres'), tot('pagCapital'),
        cobro.totalAPagar.toFixed(2), medioPago || null, numeroOperacion || null]);
    const pagoId = rows[0].id;
    for (const p of imp.detalle) {
      await db.query('INSERT INTO pago_detalle (pago_id, cuota_id, dias_mora, mora, interes, capital) VALUES ($1,$2,$3,$4,$5,$6)',
        [pagoId, p.cuotaId, p.diasMora, p.pagMora.toFixed(2), p.pagInteres.toFixed(2), p.pagCapital.toFixed(2)]);
      await db.query("UPDATE cronograma_cuotas SET estado = 'PAGADA' WHERE id = $1", [p.cuotaId]);
    }
    await db.query(
      `UPDATE estado_cuenta ec SET estado = 'PAGADO'
        WHERE ec.cuenta_credito_id = $1 AND ec.estado = 'PENDIENTE'
          AND NOT EXISTS (SELECT 1 FROM cronograma_cuotas q WHERE q.estado_cuenta_id = ec.id AND q.estado = 'PENDIENTE')
          AND NOT EXISTS (SELECT 1 FROM cronograma_cuotas q JOIN compra c ON c.id = q.compra_id
                           WHERE c.cuenta_credito_id = ec.cuenta_credito_id AND q.estado = 'PENDIENTE' AND q.fecha_vencimiento < ec.fecha_corte)`,
      [cuenta.cuenta_id]);
    await db.query(
      `UPDATE compra c SET estado = 'CANCELADA' WHERE c.cuenta_credito_id = $1 AND c.estado = 'VIGENTE'
         AND NOT EXISTS (SELECT 1 FROM cronograma_cuotas q WHERE q.compra_id = c.id AND q.estado = 'PENDIENTE')`, [cuenta.cuenta_id]);
    await registrar(db, usuario, 'REGISTRAR_PAGO', 'pago', pagoId, { clienteId, total: cobro.totalAPagar.toFixed(2), diasMora: cobro.diasMora });
    return {
      pagoId, fechaPago, medioPago: medioPago || null, numeroOperacion: numeroOperacion || null, moneda: cuenta.moneda,
      moraPagada: tot('pagMora'), interesPagado: tot('pagInteres'), capitalPagado: tot('pagCapital'),
      ...serializarCobro(cobro),
    };
  });
}

module.exports = { previsualizarCobro, procesarCobro, partidasExigibles };
