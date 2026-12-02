'use strict';
/**
 * Pruebas unitarias del motor financiero: reproducen al céntimo los 3 casos de
 * la Sección 6.d y la prueba de escritorio 7.8 del informe.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../src/finance/motor');
const F = require('../src/finance/fechas');
const V = require('../src/validar');
const config = require('../src/config');

const fx = (d, n = 2) => M.D(d).toFixed(n);

const cuentaCaso12 = {
  tipo_tasa: 'NOMINAL', tasa_interes: '0.36', cap_dias: 30,
  tipo_tasa_mora: 'EFECTIVA', tasa_mora: '0.36', cap_dias_mora: null,
  dia_corte: 20, hora_corte: '23:59', dia_pago: 26,
};

test('Fechas: días entre fechas y ciclo de corte', () => {
  assert.equal(F.diasEntre('2026-09-15', '2026-09-26'), 11);
  assert.equal(F.diasEntre('2026-09-22', '2026-10-26'), 34);
  assert.equal(F.fechaDelDia(2027, 2, 30), '2027-02-28');
  assert.deepEqual(M.determinarCiclo('2026-09-15T10:00', 20, '23:59', 26), { fechaCorte: '2026-09-20', fechaPagoRef: '2026-09-26' });
  assert.deepEqual(M.determinarCiclo('2026-09-22T10:00', 20, '23:59', 26), { fechaCorte: '2026-10-20', fechaPagoRef: '2026-10-26' });
  // hora de corte: el mismo día de corte pero después de la hora pasa al ciclo siguiente
  assert.deepEqual(M.determinarCiclo('2026-09-20T18:30', 20, '18:00', 26), { fechaCorte: '2026-10-20', fechaPagoRef: '2026-10-26' });
  assert.deepEqual(M.determinarCiclo('2026-09-20T17:59', 20, '18:00', 26), { fechaCorte: '2026-09-20', fechaPagoRef: '2026-09-26' });
  // día de pago menor que el de corte: el pago cae el mes siguiente
  assert.deepEqual(M.determinarCiclo('2026-09-10T09:00', 25, '23:59', 5), { fechaCorte: '2026-09-25', fechaPagoRef: '2026-10-05' });
});

test('Conversión de tasas (7 decimales)', () => {
  const a = M.convertirTasas('NOMINAL', '0.36', 360, 30);
  assert.equal(fx(a.TEA, 7), '0.4257609');
  assert.equal(fx(a.TEM, 7), '0.0300000');
  assert.equal(fx(a.TED, 7), '0.0009858');
  const b = M.convertirTasas('EFECTIVA', '0.20');
  assert.equal(fx(b.TEA, 7), '0.2000000');
  assert.equal(fx(b.TEM, 7), '0.0153095');
  assert.equal(fx(b.TED, 7), '0.0005066');
  const c = M.convertirTasas('NOMINAL', '0.05', 360, null); // capitalización no indicada -> diaria
  assert.equal(fx(c.TEA, 7), '0.0512674');
  assert.equal(fx(M.convertirTasas('EFECTIVA', '0.03', 30).TEA, 7), '0.4257609'); // TEM 3 % -> TEA
});

test('Caso 1: compra en cuotas con gracia total y mora (= prueba de escritorio 7.8)', () => {
  const v = M.calcularVentaCredito({ monto: '1000', modalidad: 'CUOTAS', nCuotas: 3, fechaHoraCompra: '2026-09-15T10:00', cuenta: cuentaCaso12 });
  assert.equal(v.fechaPagoRef, '2026-09-26');
  assert.equal(v.diasGracia, 11);
  assert.equal(fx(v.capitalCapitalizado), '1010.90');
  const c = v.cronograma;
  assert.deepEqual(c.map((x) => x.fechaVencimiento), ['2026-10-26', '2026-11-26', '2026-12-26']);
  assert.deepEqual(c.map((x) => fx(x.interes)), ['30.33', '20.52', '10.41']);
  assert.deepEqual(c.map((x) => fx(x.amortizacion)), ['327.05', '336.86', '346.99']);
  assert.deepEqual(c.map((x) => fx(x.cuotaMensual)), ['357.38', '357.38', '357.40']);
  assert.deepEqual(c.map((x) => fx(x.saldoFinal)), ['683.85', '346.99', '0.00']);
  // pago de la cuota 1 con 5 días de atraso
  const cobro = M.calcularCobro([{ ...c[0], teaMora: v.TEAmora }], '2026-10-31');
  assert.equal(cobro.diasMora, 5);
  assert.equal(fx(cobro.totalMora), '1.53');
  assert.equal(fx(cobro.totalAPagar), '358.91');
  const imp = M.imputarPrelacion(cobro.detalle, cobro.totalAPagar);
  assert.deepEqual([fx(imp.detalle[0].pagMora), fx(imp.detalle[0].pagInteres), fx(imp.detalle[0].pagCapital)], ['1.53', '30.33', '327.05']);
  assert.equal(fx(imp.sobrante), '0.00');
  // TCEA: sin comisiones coincide con la TEA salvo redondeo
  const tcea = M.tceaCompra(M.D(1000), v.diasGracia, c.map((x) => x.cuotaMensual));
  assert.ok(tcea.minus(v.TEA).abs().lt('0.0001'), `TCEA ${tcea} vs TEA ${v.TEA}`);
});

test('Caso 2: compras a fin de mes antes y después del corte, listado de pago y mora sobre el total', () => {
  const ventas = [
    ['2026-09-15T10:00', 'CUOTAS', '1000', 3],
    ['2026-09-22T11:00', 'FIN_DE_MES', '48.00', 1],
    ['2026-10-05T09:30', 'FIN_DE_MES', '36.00', 1],
    ['2026-10-12T18:00', 'FIN_DE_MES', '46.00', 1],
    ['2026-10-19T20:15', 'FIN_DE_MES', '30.00', 1],
  ].map(([fh, mod, monto, n]) => ({ fh, v: M.calcularVentaCredito({ monto, modalidad: mod, nCuotas: n, fechaHoraCompra: fh, cuenta: cuentaCaso12 }) }));
  // todas las de fin de mes vencen el 26/10 (la del 22/09 fue posterior al corte del 20/09)
  assert.deepEqual(ventas.slice(1).map((x) => x.v.fechaPagoRef), ['2026-10-26', '2026-10-26', '2026-10-26', '2026-10-26']);
  assert.deepEqual(ventas.slice(1).map((x) => x.v.cronograma[0].diasInteres), [34, 21, 14, 7]);
  assert.deepEqual(ventas.slice(1).map((x) => fx(x.v.cronograma[0].interes)), ['1.64', '0.75', '0.64', '0.21']);
  // crédito disponible = 2000 - capital pendiente
  const usado = ventas.reduce((s, x) => s.plus(x.v.cronograma.reduce((a, q) => a.plus(q.amortizacion), M.D(0))), M.D(0));
  assert.equal(fx(M.D(2000).minus(usado)), '829.10');
  // listado de pago en el corte del 20/10
  const ciclo = ventas.flatMap((x) => x.v.cronograma
    .filter((q) => q.fechaVencimiento === '2026-10-26')
    .map((q) => ({ ...q, fechaCompra: x.fh, modalidad: x.v.modalidad, teaMora: x.v.TEAmora })));
  const listado = M.calcularListadoPago(ciclo, [], '2026-10-26');
  assert.equal(fx(listado.totalCapital), '487.05');
  assert.equal(fx(listado.totalInteres), '33.57');
  assert.equal(fx(listado.totalExigible), '520.62');
  assert.deepEqual(listado.items.map((i) => i.fechaCompra.slice(0, 10)), ['2026-09-15', '2026-09-22', '2026-10-05', '2026-10-12', '2026-10-19']);
  // pago con 5 días de atraso: mora sobre el total
  const cobro = M.calcularCobro(ciclo, '2026-10-31');
  assert.equal(fx(cobro.totalMora), '2.23');
  assert.equal(fx(cobro.totalAPagar), '522.85');
  assert.match(M.validarMontoPago('500.00', cobro.totalAPagar), /no se permiten pagos parciales/);
  assert.equal(M.validarMontoPago('522.85', cobro.totalAPagar), null);
  // si no paga, el siguiente corte (20/11) muestra el ítem de intereses por mora al 26/11
  const sig = M.calcularListadoPago([], ciclo, '2026-11-26');
  assert.equal(fx(sig.totalVencido), '520.62');
  assert.ok(sig.items.some((i) => i.tipo === 'MORA'));
});

test('Caso 3: tasa efectiva TEA 20 % y mora nominal 5 % con capitalización diaria', () => {
  const cuenta = { ...cuentaCaso12, tipo_tasa: 'EFECTIVA', tasa_interes: '0.20', cap_dias: null, tipo_tasa_mora: 'NOMINAL', tasa_mora: '0.05', cap_dias_mora: 1 };
  const v = M.calcularVentaCredito({ monto: '1000', modalidad: 'CUOTAS', nCuotas: 3, fechaHoraCompra: '2026-09-15T10:00', cuenta });
  assert.equal(fx(v.TED, 7), '0.0005066');
  assert.equal(fx(v.TEM, 7), '0.0153095');
  assert.equal(fx(v.TEAmora, 7), '0.0512674');
  assert.equal(fx(v.capitalCapitalizado), '1005.59');
  assert.deepEqual(v.cronograma.map((x) => fx(x.cuotaMensual)), ['345.51', '345.51', '345.52']);
  assert.deepEqual(v.cronograma.map((x) => fx(x.interes)), ['15.40', '10.34', '5.21']);
  assert.deepEqual(v.cronograma.map((x) => fx(x.amortizacion)), ['330.11', '335.17', '340.31']);
  const cobro = M.calcularCobro([{ ...v.cronograma[0], teaMora: v.TEAmora }], '2026-10-31');
  assert.equal(fx(cobro.totalMora), '0.24');
  assert.equal(fx(cobro.totalAPagar), '345.75');
  const tcea3 = M.tceaOperacion(M.D(1000), 'CUOTAS', v.diasGracia, 30, v.cronograma.map((x) => x.cuotaMensual));
  assert.equal(fx(tcea3, 7), '0.2000439');
});

test('Indicadores de rentabilidad (TCEA/TIR, VAN), flujo de caja proyectado y tope BCRP', () => {
  // TCEA y VAN en cuotas (Caso 1) y fin de mes
  const v1 = M.calcularVentaCredito({ monto: '1000', modalidad: 'CUOTAS', nCuotas: 3, fechaHoraCompra: '2026-09-15T10:00', cuenta: cuentaCaso12 });
  const cuotas1 = v1.cronograma.map((x) => x.cuotaMensual);
  assert.equal(fx(M.tceaOperacion(v1.monto, 'CUOTAS', v1.diasGracia, 30, cuotas1), 7), '0.4258348');
  const van1 = M.vanOperacion(v1.monto, 'CUOTAS', v1.diasGracia, 30, cuotas1, 0.15);
  assert.ok(van1.gt(0), `VAN positivo esperado al COK 15 %, obtenido ${van1}`);
  // Interés total en cuotas incluye gracia capitalizada + intereses de cuotas (caso Fig. 12: 199 -> 207.50 -> 25.32)
  const cuenta48 = { ...cuentaCaso12, tasa_interes: '0.48' };
  const v48 = M.calcularVentaCredito({ monto: '199', modalidad: 'CUOTAS', nCuotas: 3, fechaHoraCompra: '2026-11-24T10:00', cuenta: cuenta48 });
  const intGracia = v48.capitalCapitalizado.minus(v48.monto);
  const intCuotas = v48.cronograma.reduce((s, q) => s.plus(q.interes), M.D(0));
  assert.equal(fx(intGracia), '8.50');
  assert.equal(fx(intCuotas), '16.82');
  assert.equal(fx(intGracia.plus(intCuotas)), '25.32');
  // Proyección de flujo de caja (y segregación multimoneda PEN/USD)
  const fc = M.proyectarFlujoCaja(v1.cronograma.map((q) => ({ ...q, moneda: 'PEN' })), '2026-09-15', 0.15);
  assert.equal(fc.meses.length, 3);
  assert.equal(fc.totalCapital, '1010.90');
  assert.equal(fc.totalInteres, '61.26');
  assert.equal(fc.totalPorCobrar, '1072.16');
  assert.equal(fc.totalesPorMoneda.length, 1);
  assert.equal(fc.totalesPorMoneda[0].moneda, 'PEN');
  const fcMulti = M.proyectarFlujoCaja([
    { fecha_vencimiento: '2026-10-26', amortizacion: '100.00', interes: '3.00', moneda: 'PEN' },
    { fecha_vencimiento: '2026-10-26', amortizacion: '50.00', interes: '1.50', moneda: 'USD' },
  ], '2026-09-26', 0.15);
  assert.equal(fcMulti.totalesPorMoneda.length, 2);
  assert.equal(fcMulti.totalesPorMoneda[0].totalPorCobrar, '103.00');
  assert.equal(fcMulti.totalesPorMoneda[1].totalPorCobrar, '51.50');
  // Validación exacta de tasas con Decimal y tope BCRP parametrizable
  assert.equal(V.tasaPorcentaje('36', 'tasaInteres', 'Tasa'), '0.3600000');
  assert.throws(() => V.tasaPorcentaje('0.0000001', 'tasaInteres', 'Tasa'));
  assert.doesNotThrow(() => V.validarTopeBcrp('0.6010322', 'tasaInteres', 'La tasa compensatoria', config.topeTeaCompensatoria));
  assert.throws(() => V.validarTopeBcrp('2.5000000', 'tasaInteres', 'La tasa compensatoria', config.topeTeaCompensatoria), /tope máximo BCRP/);
});
