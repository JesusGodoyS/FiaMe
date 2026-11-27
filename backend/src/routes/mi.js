'use strict';
/** Vista del cliente (solo lectura): un vecino ve su deuda en cada tienda donde compra fiado. */
const router = require('express').Router();
const { query } = require('../db');
const F = require('../finance/fechas');
const { noEncontrado } = require('../errores');
const { clienteYCuenta, resumenLinea } = require('../services/cuentas');
const corte = require('../services/corte');
const C = require('../services/consultas');

const db = { query };

/** Resuelve el registro de cliente del usuario en la tienda elegida (aislamiento por usuario). */
async function miCliente(req) {
  const { rows } = await query(
    `SELECT c.id, c.tienda_id FROM cliente c WHERE c.usuario_id = $1 AND c.activo
       AND ($2::int IS NULL OR c.tienda_id = $2) ORDER BY c.id LIMIT 1`,
    [req.usuario.id, req.query.tiendaId ? Number(req.query.tiendaId) : null]);
  if (!rows[0]) throw noEncontrado('No tiene una cuenta activa en esa tienda');
  return rows[0];
}

router.get('/tiendas', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT t.id, t.nombre_comercial, t.giro_negocio FROM cliente c JOIN tienda t ON t.id = c.tienda_id
        WHERE c.usuario_id = $1 AND c.activo AND t.activo ORDER BY t.nombre_comercial`, [req.usuario.id]);
    res.json(rows);
  } catch (e) { next(e); }
});

router.get('/resumen', async (req, res, next) => {
  try {
    const mc = await miCliente(req);
    const c = await clienteYCuenta(db, mc.tienda_id, mc.id);
    const resumen = await resumenLinea(db, c, req.query.fecha || F.hoy());
    const ultimo = (await C.listarEstadosCuenta(db, mc.tienda_id, mc.id))[0] || null;
    const tienda = (await query('SELECT nombre_comercial FROM tienda WHERE id = $1', [mc.tienda_id])).rows[0];
    res.json({ cliente: c, tienda: tienda.nombre_comercial, resumen, ultimoEstadoCuenta: ultimo });
  } catch (e) { next(e); }
});

router.get('/estados-cuenta', async (req, res, next) => {
  try { const mc = await miCliente(req); res.json(await C.listarEstadosCuenta(db, mc.tienda_id, mc.id)); } catch (e) { next(e); }
});
router.get('/estados-cuenta/:id', async (req, res, next) => {
  try {
    const mc = await miCliente(req);
    const ec = await corte.detalleEstadoCuenta(db, mc.tienda_id, Number(req.params.id));
    if (!ec || ec.cliente_id !== mc.id) throw noEncontrado('Estado de cuenta no encontrado');
    res.json(ec);
  } catch (e) { next(e); }
});
router.get('/compras', async (req, res, next) => {
  try { const mc = await miCliente(req); res.json(await C.listarCompras(db, mc.tienda_id, mc.id)); } catch (e) { next(e); }
});
router.get('/compras/:id', async (req, res, next) => {
  try { const mc = await miCliente(req); res.json(await C.detalleCompra(db, mc.tienda_id, Number(req.params.id), mc.id)); } catch (e) { next(e); }
});
router.get('/pagos', async (req, res, next) => {
  try { const mc = await miCliente(req); res.json(await C.listarPagos(db, mc.tienda_id, mc.id)); } catch (e) { next(e); }
});
router.get('/pagos/:id', async (req, res, next) => {
  try { const mc = await miCliente(req); res.json(await C.detallePago(db, mc.tienda_id, Number(req.params.id), mc.id)); } catch (e) { next(e); }
});

module.exports = router;
