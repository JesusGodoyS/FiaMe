'use strict';
/**
 * Algoritmo 7.3 RegistrarVentaCredito.
 * Valida (tienda, cliente, mora, productos, plazo, límite), calcula con el motor
 * financiero y registra en una sola transacción Compra (con la tasa pactada
 * CONGELADA), Detalle_Compra y Cronograma_Cuotas.
 */
const { tx } = require('../db');
const config = require('../config');
const M = require('../finance/motor');
const F = require('../finance/fechas');
const { rechazo } = require('../errores');
const { clienteYCuenta, creditoUtilizado, tieneCuotasVencidasImpagas } = require('./cuentas');
const { registrar } = require('../auditoria');

function construirVenta(cuenta, items, productos, modalidad, nCuotas, fechaHora) {
  let monto = M.D(0);
  const detalle = [];
  for (const it of items) {
    const p = productos.get(Number(it.productoId));
    if (!p || !p.activo) throw rechazo('Producto no disponible');
    if (modalidad === 'FIN_DE_MES' && !p.permite_fin_de_mes) throw rechazo(`"${p.descripcion}" no se vende a fin de mes`);
    if (modalidad === 'CUOTAS' && !p.permite_cuotas) throw rechazo(`"${p.descripcion}" no se vende en cuotas`);
    const cantidad = Number(it.cantidad);
    if (!Number.isInteger(cantidad) || cantidad < 1) throw rechazo('La cantidad debe ser un entero mayor o igual a 1');
    const subtotal = M.r2(M.D(p.precio_credito).times(cantidad));
    monto = monto.plus(subtotal);
    detalle.push({ productoId: p.id, descripcion: p.descripcion, cantidad, precioUnitario: M.r2(p.precio_credito), subtotal });
  }
  if (modalidad === 'CUOTAS') {
    if (!Number.isInteger(nCuotas) || nCuotas < 1 || nCuotas > cuenta.max_meses) throw rechazo(`Plazo fuera del máximo permitido (1 a ${cuenta.max_meses} meses)`, 'nCuotas');
  }
  const calc = M.calcularVentaCredito({ monto: M.r2(monto), modalidad, nCuotas: modalidad === 'CUOTAS' ? nCuotas : 1, fechaHoraCompra: fechaHora, cuenta });
  return { detalle, calc };
}

async function cargarProductos(db, tiendaId, items) {
  if (!Array.isArray(items) || items.length === 0) throw rechazo('Agregue al menos un producto');
  const ids = items.map((i) => Number(i.productoId));
  const { rows } = await db.query('SELECT * FROM producto WHERE tienda_id = $1 AND id = ANY($2)', [tiendaId, ids]);
  return new Map(rows.map((r) => [r.id, r]));
}

function serializar(calc, detalle, extra = {}) {
  const cuotasArr = calc.cronograma.map((q) => q.cuotaMensual);
  const diasInt = calc.cronograma[0]?.diasInteres || 0;
  const interesGracia = M.r2(calc.capitalCapitalizado.minus(calc.monto));
  const interesCuotas = M.r2(calc.cronograma.reduce((s, q) => s.plus(q.interes), M.D(0)));
  const totalInteres = M.r2(interesGracia.plus(interesCuotas));
  const tcea = M.tceaOperacion(calc.monto, calc.modalidad, calc.diasGracia, diasInt, cuotasArr);
  const van = M.vanOperacion(calc.monto, calc.modalidad, calc.diasGracia, diasInt, cuotasArr, config.cokReferencialAnual);
  return {
    ...extra,
    modalidad: calc.modalidad,
    monto: calc.monto.toFixed(2),
    fechaCorte: calc.fechaCorte,
    fechaPagoRef: calc.fechaPagoRef,
    tea: calc.TEA.toFixed(7), tem: calc.TEM.toFixed(7), ted: calc.TED.toFixed(7), teaMora: calc.TEAmora.toFixed(7),
    tcea: tcea.toFixed(7), tir: tcea.toFixed(7), van: van.toFixed(2),
    diasGracia: calc.diasGracia,
    capitalCapitalizado: calc.capitalCapitalizado.toFixed(2),
    interesGracia: interesGracia.toFixed(2),
    interesCuotas: interesCuotas.toFixed(2),
    detalle: detalle.map((d) => ({ ...d, precioUnitario: d.precioUnitario.toFixed(2), subtotal: d.subtotal.toFixed(2) })),
    cronograma: calc.cronograma.map((q) => ({
      numeroCuota: q.numeroCuota, fechaVencimiento: q.fechaVencimiento, diasInteres: q.diasInteres,
      saldoInicial: q.saldoInicial.toFixed(2), interes: q.interes.toFixed(2), amortizacion: q.amortizacion.toFixed(2),
      cuotaMensual: q.cuotaMensual.toFixed(2), saldoFinal: q.saldoFinal.toFixed(2),
    })),
    totalInteres: totalInteres.toFixed(2),
    totalAPagar: calc.cronograma.reduce((s, q) => s.plus(q.cuotaMensual), M.D(0)).toFixed(2),
  };
}

/** Simulación sin guardar (para mostrar el resumen antes de confirmar). */
async function simularVenta(db, usuario, { clienteId, items, modalidad, nCuotas, fechaHora }) {
  const cuenta = await clienteYCuenta(db, usuario.tiendaId, clienteId);
  const productos = await cargarProductos(db, usuario.tiendaId, items);
  const fh = F.normalizarFechaHora(fechaHora || new Date());
  const { detalle, calc } = construirVenta(cuenta, items, productos, modalidad, Number(nCuotas), fh);
  const usado = await creditoUtilizado(db, cuenta.cuenta_id);
  const disponible = M.r2(M.D(cuenta.limite_credito).minus(usado));
  return serializar(calc, detalle, {
    fechaHora: fh, moneda: cuenta.moneda, disponible: disponible.toFixed(2),
    excedeLimite: usado.plus(calc.capitalCapitalizado).gt(cuenta.limite_credito),
  });
}

async function registrarVentaCredito(usuario, { clienteId, items, modalidad, nCuotas, fechaHora }) {
  return tx(async (db) => {
    // --- 1. Validaciones de existencia y estado (con bloqueo de la cuenta) ---
    const cuenta = await clienteYCuenta(db, usuario.tiendaId, clienteId, { bloquear: true });
    if (!cuenta.activo) throw rechazo('Cliente dado de baja');
    if (cuenta.estado_cuenta !== 'ACTIVA') throw rechazo('Cuenta de crédito bloqueada');
    if (!['FIN_DE_MES', 'CUOTAS'].includes(modalidad)) throw rechazo('Modalidad inválida', 'modalidad');
    const fh = F.normalizarFechaHora(fechaHora || new Date());
    if (await tieneCuotasVencidasImpagas(db, cuenta.cuenta_id, F.soloFecha(fh))) {
      throw rechazo('Cliente en mora: compra no permitida hasta que pague su deuda vencida');
    }
    // --- 2 y 3. Monto (precio crédito), plazo y cálculo financiero ---
    const productos = await cargarProductos(db, usuario.tiendaId, items);
    const { detalle, calc } = construirVenta(cuenta, items, productos, modalidad, Number(nCuotas), fh);
    // --- 4. Límite de crédito (valida capital capitalizado para impedir disponible negativo) ---
    const usado = await creditoUtilizado(db, cuenta.cuenta_id);
    if (usado.plus(calc.capitalCapitalizado).gt(cuenta.limite_credito)) {
      const disp = M.r2(M.D(cuenta.limite_credito).minus(usado));
      const sym = cuenta.moneda === 'USD' ? 'US$' : 'S/';
      throw rechazo(`La compra (${sym} ${calc.capitalCapitalizado.toFixed(2)} capitalizado) excede el crédito disponible (${sym} ${disp.toFixed(2)})`);
    }
    // --- 8. Persistencia: la tasa pactada queda congelada en la compra ---
    const { rows } = await db.query(
      `INSERT INTO compra (cuenta_credito_id, registrado_por, fecha_hora, modalidad, n_cuotas, monto_financiado,
         moneda, tipo_tasa, tasa_interes, cap_dias, tipo_tasa_mora, tasa_mora, cap_dias_mora,
         tea_aplicada, tem_aplicada, tea_mora_aplicada, fecha_pago_ref, dias_gracia, capital_capitalizado, estado)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,'VIGENTE') RETURNING id`,
      [cuenta.cuenta_id, usuario.id, fh, modalidad, calc.nCuotas, calc.monto.toFixed(2),
        cuenta.moneda, cuenta.tipo_tasa, cuenta.tasa_interes, cuenta.cap_dias, cuenta.tipo_tasa_mora, cuenta.tasa_mora, cuenta.cap_dias_mora,
        calc.TEA.toFixed(7), calc.TEM.toFixed(7), calc.TEAmora.toFixed(7), calc.fechaPagoRef, calc.diasGracia, calc.capitalCapitalizado.toFixed(2)],
    );
    const compraId = rows[0].id;
    for (const d of detalle) {
      await db.query('INSERT INTO detalle_compra (compra_id, producto_id, cantidad, precio_unitario, subtotal) VALUES ($1,$2,$3,$4,$5)',
        [compraId, d.productoId, d.cantidad, d.precioUnitario.toFixed(2), d.subtotal.toFixed(2)]);
    }
    for (const q of calc.cronograma) {
      await db.query(
        `INSERT INTO cronograma_cuotas (compra_id, estado_cuenta_id, numero_cuota, fecha_vencimiento, dias_interes,
           saldo_inicial, interes, amortizacion, cuota_mensual, saldo_final, estado)
         VALUES ($1,NULL,$2,$3,$4,$5,$6,$7,$8,$9,'PENDIENTE')`,
        [compraId, q.numeroCuota, q.fechaVencimiento, q.diasInteres, q.saldoInicial.toFixed(2), q.interes.toFixed(2),
          q.amortizacion.toFixed(2), q.cuotaMensual.toFixed(2), q.saldoFinal.toFixed(2)]);
    }
    await registrar(db, usuario, 'REGISTRAR_VENTA', 'compra', compraId, { clienteId, monto: calc.monto.toFixed(2), modalidad });
    return serializar(calc, detalle, { compraId, fechaHora: fh, moneda: cuenta.moneda });
  });
}

module.exports = { registrarVentaCredito, simularVenta };
