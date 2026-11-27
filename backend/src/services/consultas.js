'use strict';
/** Consultas de solo lectura compartidas por el comerciante y la vista del cliente. */
const { noEncontrado } = require('../errores');

async function listarCompras(db, tiendaId, clienteId) {
  const { rows } = await db.query(
    `SELECT c.id, c.fecha_hora, c.modalidad, c.n_cuotas, c.monto_financiado, c.estado, c.tipo_tasa, c.tasa_interes, c.cap_dias,
            c.tea_aplicada, c.fecha_pago_ref, c.dias_gracia, c.capital_capitalizado, c.moneda,
            cl.id AS cliente_id, cl.nombres, cl.apellidos,
            (SELECT string_agg(p.descripcion || ' x' || dc.cantidad, ', ' ORDER BY dc.id) FROM detalle_compra dc
               JOIN producto p ON p.id = dc.producto_id WHERE dc.compra_id = c.id) AS productos,
            (SELECT COUNT(*)::int FROM cronograma_cuotas q WHERE q.compra_id = c.id AND q.estado = 'PAGADA') AS cuotas_pagadas
       FROM compra c JOIN cuenta_credito cc ON cc.id = c.cuenta_credito_id JOIN cliente cl ON cl.id = cc.cliente_id
      WHERE cl.tienda_id = $1 AND ($2::int IS NULL OR cl.id = $2)
      ORDER BY c.fecha_hora DESC, c.id DESC LIMIT 300`, [tiendaId, clienteId || null]);
  return rows;
}

async function detalleCompra(db, tiendaId, compraId, clienteId = null) {
  const { rows } = await db.query(
    `SELECT c.*, cl.id AS cliente_id, cl.nombres, cl.apellidos, cl.dni, u.username AS registrado_por_usuario
       FROM compra c JOIN cuenta_credito cc ON cc.id = c.cuenta_credito_id JOIN cliente cl ON cl.id = cc.cliente_id
       JOIN usuario u ON u.id = c.registrado_por
      WHERE c.id = $1 AND cl.tienda_id = $2 AND ($3::int IS NULL OR cl.id = $3)`, [compraId, tiendaId, clienteId]);
  if (!rows[0]) throw noEncontrado('Compra no encontrada');
  const det = await db.query(
    `SELECT dc.*, p.codigo, p.descripcion, p.marca, p.unidad_medida FROM detalle_compra dc JOIN producto p ON p.id = dc.producto_id
      WHERE dc.compra_id = $1 ORDER BY dc.id`, [compraId]);
  const cro = await db.query('SELECT * FROM cronograma_cuotas WHERE compra_id = $1 ORDER BY numero_cuota', [compraId]);
  return { ...rows[0], detalle: det.rows, cronograma: cro.rows };
}

async function listarEstadosCuenta(db, tiendaId, clienteId) {
  const { rows } = await db.query(
    `SELECT ec.*, cl.id AS cliente_id, cl.nombres, cl.apellidos, cl.dni
       FROM estado_cuenta ec JOIN cuenta_credito cc ON cc.id = ec.cuenta_credito_id JOIN cliente cl ON cl.id = cc.cliente_id
      WHERE cl.tienda_id = $1 AND ($2::int IS NULL OR cl.id = $2)
      ORDER BY ec.fecha_corte DESC, cl.apellidos LIMIT 300`, [tiendaId, clienteId || null]);
  return rows;
}

async function listarPagos(db, tiendaId, clienteId) {
  const { rows } = await db.query(
    `SELECT p.*, cl.id AS cliente_id, cl.nombres, cl.apellidos, u.username AS registrado_por_usuario
       FROM pago p JOIN cuenta_credito cc ON cc.id = p.cuenta_credito_id JOIN cliente cl ON cl.id = cc.cliente_id
       JOIN usuario u ON u.id = p.registrado_por
      WHERE cl.tienda_id = $1 AND ($2::int IS NULL OR cl.id = $2)
      ORDER BY p.fecha_pago_real DESC, p.id DESC LIMIT 300`, [tiendaId, clienteId || null]);
  return rows;
}

async function detallePago(db, tiendaId, pagoId, clienteId = null) {
  const { rows } = await db.query(
    `SELECT p.*, cl.id AS cliente_id, cl.nombres, cl.apellidos, cl.dni
       FROM pago p JOIN cuenta_credito cc ON cc.id = p.cuenta_credito_id JOIN cliente cl ON cl.id = cc.cliente_id
      WHERE p.id = $1 AND cl.tienda_id = $2 AND ($3::int IS NULL OR cl.id = $3)`, [pagoId, tiendaId, clienteId]);
  if (!rows[0]) throw noEncontrado('Pago no encontrado');
  const det = await db.query(
    `SELECT pd.*, q.numero_cuota, q.fecha_vencimiento, c.id AS compra_id, c.modalidad, c.n_cuotas, c.fecha_hora, c.tea_mora_aplicada
       FROM pago_detalle pd JOIN cronograma_cuotas q ON q.id = pd.cuota_id JOIN compra c ON c.id = q.compra_id
      WHERE pd.pago_id = $1 ORDER BY q.fecha_vencimiento, c.fecha_hora`, [pagoId]);
  return { ...rows[0], detalle: det.rows };
}

module.exports = { listarCompras, detalleCompra, listarEstadosCuenta, listarPagos, detallePago };
