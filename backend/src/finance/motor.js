'use strict';
/**
 * Motor financiero de FiaMe (Sección 6.c y Algoritmos 7.1 - 7.7 del informe).
 * Convenciones del Anexo A:
 *   - Año comercial de 360 días y mes comercial de 30 días.
 *   - Tasas con 7 decimales; montos redondeados a 2 decimales (mitad hacia arriba).
 *   - Prelación del pago: 1.º interés moratorio, 2.º interés compensatorio, 3.º capital.
 * Se usa aritmética decimal exacta (decimal.js), nunca números de punto flotante.
 */
const Decimal = require('decimal.js');
const F = require('./fechas');

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

const BASE_ANIO = 360;
const BASE_MES = 30;
const DEC_TASA = 7;
const DEC_MONTO = 2;
const PERMITIR_PAGO_PARCIAL = false;

const D = (x) => new Decimal(x ?? 0);
const r2 = (x) => D(x).toDecimalPlaces(DEC_MONTO, Decimal.ROUND_HALF_UP);
const r7 = (x) => D(x).toDecimalPlaces(DEC_TASA, Decimal.ROUND_HALF_UP);

/**
 * 7.1 ConvertirTasas: tasa pactada (nominal o efectiva) -> TEA, TEM, TED.
 * NOMINAL: TEA = (1 + TN / m)^(360 / cap) - 1, con m = plazo / cap.
 * EFECTIVA: TEA = (1 + TE)^(360 / plazo) - 1.
 * Si la tasa nominal no indica capitalización, se asume diaria (cap = 1).
 */
function convertirTasas(tipoTasa, valorTasa, plazoTasaDias = BASE_ANIO, capDias = null) {
  const valor = D(valorTasa);
  if (valor.isNegative()) throw new Error('La tasa no puede ser negativa');
  const plazo = D(plazoTasaDias || BASE_ANIO);
  let TEA;
  if (tipoTasa === 'NOMINAL') {
    const cap = D(capDias || 1);
    if (cap.lte(0) || cap.gt(plazo)) throw new Error('Capitalización inválida');
    const m = plazo.div(cap);
    const ip = valor.div(m);
    TEA = D(1).plus(ip).pow(D(BASE_ANIO).div(cap)).minus(1);
  } else if (tipoTasa === 'EFECTIVA') {
    TEA = D(1).plus(valor).pow(D(BASE_ANIO).div(plazo)).minus(1);
  } else {
    throw new Error(`Tipo de tasa desconocido: ${tipoTasa}`);
  }
  TEA = r7(TEA);
  const TEM = r7(D(1).plus(TEA).pow(D(BASE_MES).div(BASE_ANIO)).minus(1));
  const TED = r7(D(1).plus(TEA).pow(D(1).div(BASE_ANIO)).minus(1));
  return { TEA, TEM, TED };
}

/** Tasa efectiva para n días: (1 + TEA)^(n/360) - 1 (sin pasar por la TEM). */
function factorDias(TEA, dias) {
  return D(1).plus(D(TEA)).pow(D(dias).div(BASE_ANIO));
}

/** Interés compensatorio o moratorio por días: I = Monto * ((1 + TEA)^(d/360) - 1). */
function interesPorDias(monto, TEA, dias) {
  if (dias <= 0) return r2(0);
  return r2(D(monto).times(factorDias(TEA, dias).minus(1)));
}

/** Capitalización del período de gracia total: S = P * (1 + TEA)^(d/360). */
function capitalizarGracia(monto, TEA, dias) {
  return r2(D(monto).times(factorDias(TEA, Math.max(0, dias))));
}

/** Cuota constante del método francés vencido: C = S * TEM / (1 - (1 + TEM)^-n). */
function cuotaFrances(capital, TEM, n) {
  const i = D(TEM);
  if (i.isZero()) return r2(D(capital).div(n));
  return r2(D(capital).times(i).div(D(1).minus(D(1).plus(i).pow(-n))));
}

/**
 * Ciclo de la compra: si la fecha-hora de compra es posterior a la fecha y hora
 * de corte del mes, pasa al ciclo siguiente. La fecha de pago siempre es
 * posterior al corte.
 */
function determinarCiclo(fechaHoraCompra, diaCorte, horaCorte, diaPago) {
  const fh = F.normalizarFechaHora(fechaHoraCompra);
  const { y, m } = F.partes(fh);
  let corte = F.fechaDelDia(y, m, diaCorte);
  const limite = `${corte}T${String(horaCorte || '23:59').slice(0, 5)}`;
  if (fh > limite) corte = F.sumarMeses(corte, 1, diaCorte);
  const pc = F.partes(corte);
  let fechaPagoRef = F.fechaDelDia(pc.y, pc.m, diaPago);
  if (fechaPagoRef <= corte) fechaPagoRef = F.sumarMeses(fechaPagoRef, 1, diaPago);
  return { fechaCorte: corte, fechaPagoRef };
}

/**
 * 7.2 GenerarPlanCuotasFrances: período de gracia total capitalizado entre la
 * fecha de compra y la fecha de pago de referencia; luego n cuotas constantes
 * que vencen desde el mes siguiente a la fecha de pago de referencia.
 */
function generarPlanCuotasFrances(monto, TEA, TEM, n, fechaCompra, fechaPagoRef, diaPago) {
  const diasGracia = F.diasEntre(F.soloFecha(fechaCompra), fechaPagoRef);
  const capitalCapitalizado = capitalizarGracia(monto, TEA, diasGracia);
  const cuota = cuotaFrances(capitalCapitalizado, TEM, n);
  const cronograma = [];
  let saldo = capitalCapitalizado;
  for (let k = 1; k <= n; k += 1) {
    const fechaVencimiento = F.sumarMeses(fechaPagoRef, k, diaPago);
    const interes = r2(saldo.times(TEM));
    let amortizacion;
    let cuotaK;
    if (k === n) {
      amortizacion = saldo; // la última cuota cancela el saldo exacto (ajuste de redondeo)
      cuotaK = r2(amortizacion.plus(interes));
    } else {
      amortizacion = r2(cuota.minus(interes));
      cuotaK = cuota;
    }
    const saldoFinal = r2(saldo.minus(amortizacion));
    cronograma.push({
      numeroCuota: k,
      fechaVencimiento,
      diasInteres: BASE_MES,
      saldoInicial: saldo,
      interes,
      amortizacion,
      cuotaMensual: cuotaK,
      saldoFinal,
    });
    saldo = saldoFinal;
  }
  return { cronograma, diasGracia, capitalCapitalizado, cuota };
}

/**
 * Cálculo de una venta al crédito (parte de cálculo del Algoritmo 7.3).
 * Recibe las condiciones de la cuenta y devuelve todo lo que se congela en Compra.
 */
function calcularVentaCredito({ monto, modalidad, nCuotas, fechaHoraCompra, cuenta }) {
  const montoD = r2(monto);
  if (montoD.lte(0)) throw new Error('El monto de la venta debe ser mayor que cero');
  const { fechaCorte, fechaPagoRef } = determinarCiclo(fechaHoraCompra, cuenta.dia_corte, cuenta.hora_corte, cuenta.dia_pago);
  const { TEA, TEM, TED } = convertirTasas(cuenta.tipo_tasa, cuenta.tasa_interes, BASE_ANIO, cuenta.cap_dias);
  const mora = convertirTasas(cuenta.tipo_tasa_mora, cuenta.tasa_mora, BASE_ANIO, cuenta.cap_dias_mora);
  const fechaCompra = F.soloFecha(F.normalizarFechaHora(fechaHoraCompra));
  let resultado;
  if (modalidad === 'FIN_DE_MES') {
    const dias = F.diasEntre(fechaCompra, fechaPagoRef);
    const interes = interesPorDias(montoD, TEA, dias);
    resultado = {
      nCuotas: 1,
      diasGracia: 0,
      capitalCapitalizado: montoD,
      cronograma: [{
        numeroCuota: 1,
        fechaVencimiento: fechaPagoRef,
        diasInteres: dias,
        saldoInicial: montoD,
        interes,
        amortizacion: montoD,
        cuotaMensual: r2(montoD.plus(interes)),
        saldoFinal: r2(0),
      }],
    };
  } else if (modalidad === 'CUOTAS') {
    const plan = generarPlanCuotasFrances(montoD, TEA, TEM, nCuotas, fechaCompra, fechaPagoRef, cuenta.dia_pago);
    resultado = { nCuotas, diasGracia: plan.diasGracia, capitalCapitalizado: plan.capitalCapitalizado, cronograma: plan.cronograma };
  } else {
    throw new Error('Modalidad inválida');
  }
  return { monto: montoD, modalidad, fechaCorte, fechaPagoRef, TEA, TEM, TED, TEAmora: mora.TEA, ...resultado };
}

/**
 * Listado de pago en la fecha de corte (parte de cálculo del Algoritmo 7.5).
 * cuotasCiclo: cuotas que vencen en la fecha de pago del ciclo.
 * cuotasVencidas: cuotas impagas de ciclos anteriores; generan el ítem
 * "Intereses por mora" proyectado a la nueva fecha de pago.
 */
function calcularListadoPago(cuotasCiclo, cuotasVencidas, fechaPagoEsperada) {
  const items = [];
  let totalCapital = r2(0);
  let totalInteres = r2(0);
  const ordenadas = [...cuotasCiclo].sort((a, b) => (a.fechaCompra < b.fechaCompra ? -1 : a.fechaCompra > b.fechaCompra ? 1 : a.numeroCuota - b.numeroCuota));
  for (const c of ordenadas) {
    totalCapital = totalCapital.plus(c.amortizacion);
    totalInteres = totalInteres.plus(c.interes);
    items.push({ tipo: c.modalidad, ...c, subtotal: r2(D(c.amortizacion).plus(c.interes)) });
  }
  let totalVencido = r2(0);
  let totalMora = r2(0);
  for (const v of cuotasVencidas) {
    const pendiente = r2(D(v.amortizacion).plus(v.interes));
    const dias = Math.max(0, F.diasEntre(v.fechaVencimiento, fechaPagoEsperada));
    const mora = interesPorDias(pendiente, v.teaMora, dias);
    totalVencido = totalVencido.plus(pendiente);
    totalMora = totalMora.plus(mora);
    items.push({ tipo: 'VENCIDO', ...v, subtotal: pendiente });
    items.push({ tipo: 'MORA', cuotaId: v.cuotaId, fechaCompra: v.fechaCompra, descripcion: `Intereses por mora (${dias} días al ${F.formatoPeru(fechaPagoEsperada)})`, diasMora: dias, subtotal: mora, mora });
  }
  const totalExigible = r2(totalCapital.plus(totalInteres).plus(totalVencido).plus(totalMora));
  return { items, totalCapital: r2(totalCapital), totalInteres: r2(totalInteres), totalVencido: r2(totalVencido), totalMora: r2(totalMora), totalExigible };
}

/**
 * Cobro con prelación (parte de cálculo del Algoritmo 7.4).
 * partidas: cuotas exigibles con {amortizacion, interes, fechaVencimiento, teaMora}.
 * La mora se calcula sobre el pago total que debió hacerse (interés + capital).
 */
function calcularCobro(partidas, fechaPagoEfectiva) {
  const detalle = partidas
    .slice()
    .sort((a, b) => (a.fechaVencimiento < b.fechaVencimiento ? -1 : a.fechaVencimiento > b.fechaVencimiento ? 1 : a.numeroCuota - b.numeroCuota))
    .map((p) => {
      const pendiente = r2(D(p.amortizacion).plus(p.interes));
      const diasMora = Math.max(0, F.diasEntre(p.fechaVencimiento, fechaPagoEfectiva));
      const mora = diasMora > 0 ? interesPorDias(pendiente, p.teaMora, diasMora) : r2(0);
      return { ...p, interes: r2(p.interes), amortizacion: r2(p.amortizacion), pendiente, diasMora, mora };
    });
  const totalMora = r2(detalle.reduce((s, p) => s.plus(p.mora), D(0)));
  const totalInteres = r2(detalle.reduce((s, p) => s.plus(p.interes), D(0)));
  const totalCapital = r2(detalle.reduce((s, p) => s.plus(p.amortizacion), D(0)));
  const totalAPagar = r2(totalMora.plus(totalInteres).plus(totalCapital));
  const diasMora = detalle.reduce((m, p) => Math.max(m, p.diasMora), 0);
  return { detalle, totalMora, totalInteres, totalCapital, totalAPagar, diasMora };
}

/** Imputación por prelación (Art. 1257 C.C. + regla del enunciado): mora -> interés -> capital. */
function imputarPrelacion(detalle, montoRecibido) {
  let bolsa = r2(montoRecibido);
  const res = detalle.map((p) => ({ ...p, pagMora: r2(0), pagInteres: r2(0), pagCapital: r2(0) }));
  for (const p of res) { p.pagMora = Decimal.min(bolsa, p.mora); bolsa = bolsa.minus(p.pagMora); }
  for (const p of res) { p.pagInteres = Decimal.min(bolsa, p.interes); bolsa = bolsa.minus(p.pagInteres); }
  for (const p of res) { p.pagCapital = Decimal.min(bolsa, p.amortizacion); bolsa = bolsa.minus(p.pagCapital); }
  return { detalle: res, sobrante: bolsa };
}

/** Regla: no se permiten pagos parciales ni excedentes. */
function validarMontoPago(montoRecibido, totalAPagar) {
  if (!PERMITIR_PAGO_PARCIAL && !r2(montoRecibido).equals(r2(totalAPagar))) {
    return `El pago debe ser exactamente ${r2(totalAPagar).toFixed(2)} (no se permiten pagos parciales)`;
  }
  return null;
}

/**
 * TCEA de una compra en cuotas: tasa i que iguala el monto financiado con el
 * valor actual de las cuotas, con tiempos comerciales t_k = días de gracia + 30k.
 * Como FiaMe no cobra comisiones ni gastos, la TCEA coincide con la TEA
 * (salvo diferencias de redondeo de las cuotas) y equivale a la TIR anualizada del comercio.
 */
function tceaCompra(monto, diasGracia, cuotas) {
  const va = (i) => cuotas.reduce((s, c, k) => s.plus(D(c).div(D(1).plus(i).pow(D(diasGracia + BASE_MES * (k + 1)).div(BASE_ANIO)))), D(0));
  let lo = D(0);
  let hi = D(10);
  for (let it = 0; it < 200; it += 1) {
    const mid = lo.plus(hi).div(2);
    if (va(mid).gt(monto)) lo = mid; else hi = mid;
  }
  return r7(lo.plus(hi).div(2));
}

/**
 * TCEA / TIR efectiva anual de cualquier operación (CUOTAS o FIN_DE_MES).
 * En compras a fin de mes con un único pago C a d días: TCEA = (C / P)^(360/d) - 1.
 */
function tceaOperacion(monto, modalidad, diasGracia, diasInteres, cuotas) {
  if (!cuotas || cuotas.length === 0) return r7(0);
  if (modalidad === 'FIN_DE_MES') {
    const d = Math.max(1, Number(diasInteres || 0));
    const pago = D(cuotas[0]);
    if (pago.lte(monto)) return r7(0);
    return r7(pago.div(D(monto)).pow(D(BASE_ANIO).div(d)).minus(1));
  }
  return tceaCompra(monto, Number(diasGracia || 0), cuotas);
}

/**
 * Valor Actual Neto (VAN) de una operación crediticia desde la perspectiva del comercio,
 * descontando las cuotas futuras a un Costo de Oportunidad del Capital (COK anual, base 360).
 */
function vanOperacion(monto, modalidad, diasGracia, diasInteres, cuotas, cokAnual = 0.15) {
  const cok = D(cokAnual);
  let vp = D(0);
  if (modalidad === 'FIN_DE_MES') {
    const d = Math.max(0, Number(diasInteres || 0));
    vp = D(cuotas[0] || 0).div(D(1).plus(cok).pow(D(d).div(BASE_ANIO)));
  } else {
    cuotas.forEach((c, k) => {
      const t = Number(diasGracia || 0) + BASE_MES * (k + 1);
      vp = vp.plus(D(c).div(D(1).plus(cok).pow(D(t).div(BASE_ANIO))));
    });
  }
  return r2(vp.minus(D(monto)));
}

/**
 * Proyección de flujo de caja de la cartera pendiente de cobro agrupada por mes (YYYY-MM),
 * más el VAN de la cartera frente al capital pendiente descontado al COK anual de referencia.
 */
function proyectarFlujoCaja(cuotasPendientes, fechaReferencia, cokAnual = 0.15) {
  const porMes = new Map();
  const porMon = new Map();
  let capitalTotal = D(0);
  let interesTotal = D(0);
  let vpFlujos = D(0);
  const cok = D(cokAnual);
  for (const q of cuotasPendientes) {
    const mes = String(q.fecha_vencimiento || q.fechaVencimiento).slice(0, 7);
    const moneda = q.moneda || 'PEN';
    const key = `${mes}|${moneda}`;
    const cap = D(q.amortizacion);
    const int = D(q.interes);
    const tot = cap.plus(int);
    const acc = porMes.get(key) || { mes, moneda, capital: D(0), interes: D(0), total: D(0), cuotas: 0 };
    acc.capital = acc.capital.plus(cap);
    acc.interes = acc.interes.plus(int);
    acc.total = acc.total.plus(tot);
    acc.cuotas += 1;
    porMes.set(key, acc);

    const dias = Math.max(0, F.diasEntre(fechaReferencia, String(q.fecha_vencimiento || q.fechaVencimiento).slice(0, 10)));
    const vp = tot.div(D(1).plus(cok).pow(D(dias).div(BASE_ANIO)));
    const monAcc = porMon.get(moneda) || { moneda, capital: D(0), interes: D(0), vp: D(0) };
    monAcc.capital = monAcc.capital.plus(cap);
    monAcc.interes = monAcc.interes.plus(int);
    monAcc.vp = monAcc.vp.plus(vp);
    porMon.set(moneda, monAcc);

    capitalTotal = capitalTotal.plus(cap);
    interesTotal = interesTotal.plus(int);
    vpFlujos = vpFlujos.plus(vp);
  }
  const meses = [...porMes.values()]
    .sort((a, b) => (a.mes < b.mes ? -1 : a.mes > b.mes ? 1 : a.moneda.localeCompare(b.moneda)))
    .map((m) => ({
      mes: m.mes,
      moneda: m.moneda,
      cuotas: m.cuotas,
      capital: r2(m.capital).toFixed(2),
      interes: r2(m.interes).toFixed(2),
      total: r2(m.total).toFixed(2),
    }));
  const totalesPorMoneda = [...porMon.values()]
    .sort((a, b) => a.moneda.localeCompare(b.moneda))
    .map((m) => ({
      moneda: m.moneda,
      totalCapital: r2(m.capital).toFixed(2),
      totalInteres: r2(m.interes).toFixed(2),
      totalPorCobrar: r2(m.capital.plus(m.interes)).toFixed(2),
      vanCartera: r2(m.vp.minus(m.capital)).toFixed(2),
    }));
  const totalPorCobrar = r2(capitalTotal.plus(interesTotal));
  const vanCartera = r2(vpFlujos.minus(capitalTotal));
  return {
    cokAnual: r7(cok).toFixed(7),
    totalCapital: r2(capitalTotal).toFixed(2),
    totalInteres: r2(interesTotal).toFixed(2),
    totalPorCobrar: totalPorCobrar.toFixed(2),
    vanCartera: vanCartera.toFixed(2),
    totalesPorMoneda,
    meses,
  };
}

module.exports = {
  BASE_ANIO, BASE_MES, DEC_TASA, DEC_MONTO, PERMITIR_PAGO_PARCIAL,
  D, r2, r7,
  convertirTasas, factorDias, interesPorDias, capitalizarGracia, cuotaFrances,
  determinarCiclo, generarPlanCuotasFrances, calcularVentaCredito,
  calcularListadoPago, calcularCobro, imputarPrelacion, validarMontoPago,
  tceaCompra, tceaOperacion, vanOperacion, proyectarFlujoCaja,
};
