'use strict';
/** Administrador del negocio: ventas al crédito, cortes, estados de cuenta, pagos, panel y auditoría. */
const router = require('express').Router();
const config = require('../config');
const { query } = require('../db');
const V = require('../validar');
const F = require('../finance/fechas');
const M = require('../finance/motor');
const { noEncontrado } = require('../errores');
const ventas = require('../services/ventas');
const corte = require('../services/corte');
const pagos = require('../services/pagos');
const C = require('../services/consultas');

const db = { query };
const datosVenta = (b) => ({
  clienteId: V.entero(b.clienteId, 'clienteId', 'El cliente', 1, 2 ** 31 - 1),
  items: b.items,
  modalidad: V.uno(b.modalidad, 'modalidad', 'La modalidad', ['FIN_DE_MES', 'CUOTAS']),
  nCuotas: b.modalidad === 'CUOTAS' ? V.entero(b.nCuotas, 'nCuotas', 'El número de cuotas', 1, 36) : 1,
  fechaHora: b.fechaHora ? V.fechaHora(b.fechaHora, 'fechaHora', 'La fecha y hora de compra') : undefined,
});

router.post('/ventas/simular', async (req, res, next) => {
  try { res.json(await ventas.simularVenta(db, req.usuario, datosVenta(req.body))); } catch (e) { next(e); }
});
router.post('/ventas', async (req, res, next) => {
  try { res.status(201).json(await ventas.registrarVentaCredito(req.usuario, datosVenta(req.body))); } catch (e) { next(e); }
});
router.get('/compras', async (req, res, next) => {
  try { res.json(await C.listarCompras(db, req.usuario.tiendaId, req.query.clienteId ? Number(req.query.clienteId) : null)); } catch (e) { next(e); }
});
router.get('/compras/:id', async (req, res, next) => {
  try { res.json(await C.detalleCompra(db, req.usuario.tiendaId, Number(req.params.id))); } catch (e) { next(e); }
});

router.post('/cortes', async (req, res, next) => {
  try {
    const fecha = V.fecha(req.body.fechaCorte, 'fechaCorte', 'La fecha de corte');
    res.json(await corte.ejecutarCorte(req.usuario, fecha, req.body.clienteId ? Number(req.body.clienteId) : null));
  } catch (e) { next(e); }
});
router.get('/estados-cuenta', async (req, res, next) => {
  try { res.json(await C.listarEstadosCuenta(db, req.usuario.tiendaId, req.query.clienteId ? Number(req.query.clienteId) : null)); } catch (e) { next(e); }
});
router.get('/estados-cuenta/:id', async (req, res, next) => {
  try {
    const ec = await corte.detalleEstadoCuenta(db, req.usuario.tiendaId, Number(req.params.id));
    if (!ec) throw noEncontrado('Estado de cuenta no encontrado');
    res.json(ec);
  } catch (e) { next(e); }
});

router.post('/pagos/previsualizar', async (req, res, next) => {
  try {
    const fecha = V.fecha(req.body.fechaPago, 'fechaPago', 'La fecha de pago');
    res.json(await pagos.previsualizarCobro(db, req.usuario, Number(req.body.clienteId), fecha));
  } catch (e) { next(e); }
});
router.post('/pagos', async (req, res, next) => {
  try {
    const b = req.body;
    const datos = {
      clienteId: Number(b.clienteId),
      fechaPago: V.fecha(b.fechaPago, 'fechaPago', 'La fecha de pago'),
      montoRecibido: V.monto(b.montoRecibido, 'montoRecibido', 'El monto recibido', { estricto: true }),
      medioPago: b.medioPago ? V.uno(b.medioPago, 'medioPago', 'El medio de pago', ['EFECTIVO', 'YAPE', 'PLIN', 'TRANSFERENCIA']) : null,
      numeroOperacion: V.texto(b.numeroOperacion, 'numeroOperacion', 'El número de operación', { max: 30, requerido: false }),
    };
    res.status(201).json(await pagos.procesarCobro(req.usuario, datos));
  } catch (e) { next(e); }
});
router.get('/pagos', async (req, res, next) => {
  try { res.json(await C.listarPagos(db, req.usuario.tiendaId, req.query.clienteId ? Number(req.query.clienteId) : null)); } catch (e) { next(e); }
});
router.get('/pagos/:id', async (req, res, next) => {
  try { res.json(await C.detallePago(db, req.usuario.tiendaId, Number(req.params.id))); } catch (e) { next(e); }
});

router.get('/dashboard', async (req, res, next) => {
  try {
    const t = req.usuario.tiendaId;
    const fecha = req.query.fecha || F.hoy();
    const [a, proximos, pendientes, porMoneda, cobradoPorMoneda] = await Promise.all([
      query(
        `SELECT (SELECT COUNT(*)::int FROM cliente WHERE tienda_id = $1 AND activo) AS clientes,
                (SELECT COUNT(*)::int FROM producto WHERE tienda_id = $1 AND activo) AS productos,
                (SELECT COALESCE(SUM(q.amortizacion),0) FROM cronograma_cuotas q JOIN compra c ON c.id = q.compra_id
                   JOIN cuenta_credito cc ON cc.id = c.cuenta_credito_id JOIN cliente cl ON cl.id = cc.cliente_id
                  WHERE cl.tienda_id = $1 AND q.estado = 'PENDIENTE') AS cartera,
                (SELECT COUNT(DISTINCT cl.id)::int FROM cronograma_cuotas q JOIN compra c ON c.id = q.compra_id
                   JOIN cuenta_credito cc ON cc.id = c.cuenta_credito_id JOIN cliente cl ON cl.id = cc.cliente_id
                  WHERE cl.tienda_id = $1 AND q.estado = 'PENDIENTE' AND q.fecha_vencimiento < $2) AS en_mora,
                (SELECT COALESCE(SUM(monto_total_pagado),0) FROM pago p JOIN cuenta_credito cc ON cc.id = p.cuenta_credito_id
                   JOIN cliente cl ON cl.id = cc.cliente_id WHERE cl.tienda_id = $1) AS cobrado`, [t, fecha]),
      query(
        `SELECT cc.dia_corte, COUNT(*)::int AS clientes FROM cliente cl JOIN cuenta_credito cc ON cc.cliente_id = cl.id
          WHERE cl.tienda_id = $1 AND cl.activo GROUP BY cc.dia_corte ORDER BY cc.dia_corte`, [t]),
      query(
        `SELECT q.fecha_vencimiento, q.amortizacion, q.interes, c.moneda
           FROM cronograma_cuotas q JOIN compra c ON c.id = q.compra_id
           JOIN cuenta_credito cc ON cc.id = c.cuenta_credito_id JOIN cliente cl ON cl.id = cc.cliente_id
          WHERE cl.tienda_id = $1 AND q.estado = 'PENDIENTE'
          ORDER BY q.fecha_vencimiento`, [t]),
      query(
        `SELECT c.moneda, COALESCE(SUM(q.amortizacion),0) AS cartera
           FROM cronograma_cuotas q JOIN compra c ON c.id = q.compra_id
           JOIN cuenta_credito cc ON cc.id = c.cuenta_credito_id JOIN cliente cl ON cl.id = cc.cliente_id
          WHERE cl.tienda_id = $1 AND q.estado = 'PENDIENTE'
          GROUP BY c.moneda ORDER BY c.moneda`, [t]),
      query(
        `SELECT cc.moneda, COALESCE(SUM(p.monto_total_pagado),0) AS cobrado
           FROM pago p JOIN cuenta_credito cc ON cc.id = p.cuenta_credito_id
           JOIN cliente cl ON cl.id = cc.cliente_id
          WHERE cl.tienda_id = $1
          GROUP BY cc.moneda ORDER BY cc.moneda`, [t]),
    ]);
    const flujoCaja = M.proyectarFlujoCaja(pendientes.rows, fecha, config.cokReferencialAnual);
    res.json({
      ...a.rows[0],
      cartera: M.r2(a.rows[0].cartera).toFixed(2),
      cobrado: M.r2(a.rows[0].cobrado).toFixed(2),
      porMoneda: porMoneda.rows.map((r) => ({ moneda: r.moneda, cartera: M.r2(r.cartera).toFixed(2) })),
      cobradoPorMoneda: cobradoPorMoneda.rows.map((r) => ({ moneda: r.moneda, cobrado: M.r2(r.cobrado).toFixed(2) })),
      flujoCaja,
      cortes: proximos.rows,
    });
  } catch (e) { next(e); }
});

router.get('/auditoria', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT a.*, u.username FROM auditoria a LEFT JOIN usuario u ON u.id = a.usuario_id
        WHERE a.tienda_id = $1 ORDER BY a.id DESC LIMIT 200`, [req.usuario.tiendaId]);
    res.json(rows);
  } catch (e) { next(e); }
});

module.exports = router;
